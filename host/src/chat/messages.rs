//! The user's messages in a chat: typed (`send`) or relayed from a voice call (`chat::calls`).

use crate::agent::bot::Cmd;
use crate::hub::Hub;
use crate::store::{BotConfig, Entry, EntryKind, Lane, now_ms};
use anyhow::{Result, anyhow, bail, ensure};
use serde_json::Value;
use std::sync::Arc;

/// Posts `data` (the message's text and what it carries) as the user's newest message in `cfg`'s chat and hands it
/// on: to the bot's agent, or to a group's members.
pub fn post(hub: &Arc<Hub>, cfg: &BotConfig, data: Value) -> Result<Entry> {
    let e = save(hub, cfg, data)?;
    hand_on(hub, cfg, &e)?;
    Ok(e)
}

/// [`post`]'s first half, `data` saved as the user's newest message in `cfg`'s chat: for a caller to whom a message
/// that was never saved differs from one that was saved and not taken.
pub fn save(hub: &Hub, cfg: &BotConfig, mut data: Value) -> Result<Entry> {
    // `/side` is answered by a throwaway agent, not a turn of the bot's own: it isn't queued behind one. Only the
    // user's own typing in a bot's or group's chat: what the host, a call or a card passes on (`from`) and a thread's
    // messages (its brief, words that reopen it) are never a command.
    let typed = data["from"].is_null() && !cfg.is_thread();
    if typed && data["text"].as_str().and_then(crate::chat::side::parse).is_some() {
        data["side"] = true.into();
    }
    // `/plan <topic>` opens a plan thread (`chat::work::plan`): like `/side`, never a turn of the bot's own.
    if typed && !cfg.is_group() && data["text"].as_str().and_then(crate::chat::work::plan::parse).is_some() {
        data["plan"] = true.into();
    }
    let aside = data["side"] == true || data["plan"] == true;
    // A group has no agent of its own to queue behind: its message is simply sent.
    data["status"] = (if cfg.is_group() || aside { "sent" } else { "queued" }).into();
    // An aside takes the turn the chat is on: a new one would read as the running turn to every client.
    let turn = if aside { hub.store.live_turn(&cfg.id) } else { hub.store.max_turn(&cfg.id) + 1 };
    let e = hub
        .add_entry(&Lane::main(&cfg.id), EntryKind::User, turn, &data)
        .ok_or_else(|| anyhow!("couldn't save the message"))?;
    // Before the turn starts, so its reply lands unread. Not a thread's: a message to one is posted under its box's
    // lock, which marking it seen takes (`work::mark_seen`); the app showing the thread marks it.
    if !cfg.is_thread()
        && let Err(error) = hub.mark_read(&cfg.id)
    {
        tracing::warn!(error = format!("{error:#}"), bot = %cfg.id, "couldn't mark bot read after send");
    }
    Ok(e)
}

/// [`post`]'s second half: the saved message `e` goes to the bot's agent, or to a group's members.
pub fn hand_on(hub: &Arc<Hub>, cfg: &BotConfig, e: &Entry) -> Result<()> {
    // `/side <question>`: answered off to the side, never as a turn the bot's queue has to run.
    if e.data["side"] == true {
        crate::chat::side::handle(hub, cfg, e);
        return Ok(());
    }
    if e.data["plan"] == true {
        crate::chat::work::plan::handle_command(hub, cfg, e);
        return Ok(());
    }
    report_skills(hub, cfg, e);
    let lane = Lane::main(&cfg.id);
    if cfg.is_group() {
        // Each member reads it in its room prompt (`chat::group`).
        crate::chat::group::start(hub, cfg, lane);
    } else {
        // `/skill …` reaches the agent as "read this skill first"; the chat keeps what was typed.
        let prompt = crate::chat::prompt::of_entry(hub, cfg, e);
        hub.send_cmd(&cfg.id, Cmd::Send { lane, entry_id: e.id.clone(), text: prompt })?;
    }
    Ok(())
}
/// Edits the user's sent message `id` and hands the edited text to the bot as a new turn, so a message
/// sent by mistake is answered again. The edited message and its new answer replace the old ones in the
/// chat; the earlier versions stay in the transcript behind the version arrows, but are left out of search,
/// memory and the Library.
pub fn edit(hub: &Arc<Hub>, cfg: &BotConfig, id: &str, text: &str) -> Result<Entry> {
    if cfg.is_group() {
        bail!("a group's messages can't be edited");
    }
    let text = text.trim();
    // Checked before anything changes, so a refused edit leaves the message as it was.
    let before = hub.store.entry(id).filter(|e| e.bot_id == cfg.id && e.kind == EntryKind::User.as_str());
    let before = before.ok_or_else(|| anyhow!("unknown message"))?;
    ensure!(before.data["call"].is_null(), "a call's messages can't be edited");
    match before.data["status"].as_str() {
        None | Some("sent") => {}
        Some("queued" | "sending") => bail!("this message is still waiting to be sent"),
        Some(_) => bail!("this message wasn't sent"),
    }
    if text.is_empty() && before.data["attachments"].as_array().is_none_or(Vec::is_empty) {
        bail!("empty message");
    }
    // Sent again unchanged (a retried request): the message is already right, and it needs no second answer.
    if text == before.data["text"].as_str().unwrap_or_default() {
        return Ok(before);
    }
    // Every version of the message, oldest first: the edit becomes the next one, and the rest (with the
    // answers they got) stand down behind the arrows.
    let root = before.data["editOf"].as_str().unwrap_or(&before.id).to_owned();
    let versions = hub.store.message_versions(&cfg.id, &root)?;
    let version = versions.iter().filter_map(|v| v.data["version"].as_u64()).max().unwrap_or(1) + 1;
    let ids: Vec<String> = versions.iter().map(|v| v.id.clone()).collect();
    let turns: Vec<i64> = versions.iter().map(|v| v.turn).collect();
    hub.supersede_versions(&cfg.id, &ids, &turns)?;

    let turn = hub.store.max_turn(&cfg.id) + 1;
    let mut data = before.data.clone();
    data["status"] = "queued".into();
    data["text"] = text.into();
    data["editedAt"] = now_ms().into();
    data["editOf"] = root.into();
    data["version"] = version.into();
    if let Some(object) = data.as_object_mut() {
        // New reactions belong to this version; a nonce echoes the send that first created the message.
        object.remove("superseded");
        object.remove("reactions");
        object.remove("botReactions");
        object.remove("clientNonce");
    }
    let e = hub
        .add_entry(&Lane::main(&cfg.id), EntryKind::User, turn, &data)
        .ok_or_else(|| anyhow!("couldn't save the message"))?;
    // Before the turn starts, so its reply lands unread.
    if let Err(error) = hub.mark_read(&cfg.id) {
        tracing::warn!(%error, bot = %cfg.id, "couldn't mark bot read after an edit");
    }
    let prompt = edited_prompt(hub, cfg, &before, &e);
    hub.send_cmd(&cfg.id, Cmd::Send { lane: Lane::main(&cfg.id), entry_id: e.id.clone(), text: prompt })?;
    Ok(e)
}

/// What the agent reads for an edit: the message it replaces, then the edited one, so its session doesn't carry
/// on from a version the user has replaced.
fn edited_prompt(hub: &Hub, cfg: &BotConfig, before: &Entry, entry: &Entry) -> String {
    let prompt = crate::chat::prompt::of_entry(hub, cfg, entry);
    let previous = crate::store::message_text(&before.data);
    if previous.is_empty() {
        return prompt;
    }
    let previous: String = previous.chars().take(500).collect();
    format!(
        "[Codync: the user edited their message. It was: \"{previous}\"\n\
         It now reads as below; the earlier version and your answer to it are replaced. Answer the edited message.]\n{prompt}"
    )
}

/// `skill_command_sent` for a user's message that names skills the bot (a group: any of its members) has on, or its
/// agent's own skills later in the text (a warning too when one's file is gone).
fn report_skills(hub: &Hub, cfg: &BotConfig, e: &Entry) {
    if e.data["from"] == "host" {
        return;
    }
    let text = e.data["text"].as_str().unwrap_or_default();
    let (enabled, agent) = if cfg.is_group() {
        (crate::chat::group::members_skills(hub, cfg), crate::agent::bot::NamedSkills::default())
    } else {
        (cfg.skills.clone(), crate::agent::bot::agent_skills(hub, cfg, text))
    };
    let skills = crate::market::Askable { enabled: &enabled, agent: &agent.found };
    let Some(asked) = crate::market::asked_skills(skills, &agent.gone, text, crate::market::Words::of(&e.data)) else {
        return;
    };
    if asked.agent_skills_missing > 0 {
        tracing::warn!(bot = %cfg.id, missing = asked.agent_skills_missing, "the agent's skill files are gone; sent as text");
    }
    crate::analytics::skill_command_sent(hub, asked);
}
