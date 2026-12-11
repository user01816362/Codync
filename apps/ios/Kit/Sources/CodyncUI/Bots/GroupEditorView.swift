import CodyncKit
import SwiftUI

/// Change a group chat's name, what it's for and who's in it. Bots are picked like
/// recipients: chips on top, a search, and the bots not in it yet.
public struct GroupEditorView: View {
    @Environment(BotStore.self) private var model
    @Environment(\.dismissModal) private var dismiss
    let groupId: String
    @State private var name: String
    @State private var about: String
    @State private var members: [String]
    /// The group's limits on its room turns; nil from a host without them.
    @State private var limits: [String: Limit]?
    @State private var query = ""
    @State private var avatar = false
    @State private var adding = false
    @State private var saving = false
    @State private var inbox = false
    @State private var storage = false
    @State private var meeting = false
    @State private var tasks = false
    @State private var library = false
    @State private var artifact: ArtifactTarget?
    @State private var error: String?
    @State private var confirmDelete: Bot?

    public init(group: Bot) {
        groupId = group.id
        _name = State(initialValue: group.name)
        _about = State(initialValue: group.description)
        _members = State(initialValue: group.members)
        _limits = State(initialValue: group.limits)
    }

    private var picked: [Bot] { members.compactMap { model.bots[$0] } }
    /// Bots that can still join, filtered by the search.
    private var candidates: [Bot] {
        let q = query.trimmingCharacters(in: .whitespaces)
        return model.roster.filter { model.bots[groupId]?.meeting != true && !$0.isGroup && !members.contains($0.id) && (q.isEmpty || $0.name.localizedCaseInsensitiveContains(q)) }
    }
    private var canSave: Bool { !members.isEmpty && !saving && !model.isOffline }

    public var body: some View {
        VStack(spacing: 0) {
            ModalHeader("Group chat") {
                if saving {
                    Spinner()
                } else {
                    IconButton("Save", systemImage: "checkmark") { save() }
                        .disabled(!canSave)
                }
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    CardSection("Profile") {
                        VStack(alignment: .leading, spacing: 12) {
                            Button { withAnimation(Motion.layout) { avatar.toggle() } } label: {
                                ValueRow("Avatar") {
                                    if let icon = model.icons["bot:\(groupId)"] { CustomIconView(icon: icon, size: 28) }
                                    else { GroupAvatar(members: picked, size: 28) }
                                }.contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Edit group avatar")
                            if avatar { CustomIconEditor(target: "bot:\(groupId)").transition(.opacity) }
                        }
                        Field("Name") {
                            TextField(defaultName, text: $name).fieldBox().disabled(saving)
                        }
                        Field("Group instructions", detail: "What this group works on. Each member keeps its own instructions.") {
                            TextField("What this group works on", text: $about, axis: .vertical)
                                .lineLimit(3...8).fieldBox().disabled(saving || model.bots[groupId]?.meeting == true)
                        }
                    }
                    CardSection("Group activity") {
                        GroupSettingsAction(title: model.bots[groupId]?.meeting == true ? "Meeting room" : "Create meeting room", icon: "person.2") { meeting = true }
                        GroupSettingsAction(title: "Group tasks", icon: "checklist") { tasks = true }
                        GroupSettingsAction(title: "Group inbox", icon: "tray") { inbox = true }
                        GroupSettingsAction(title: "Library", icon: "folder") { library = true }
                    }
                    CardSection("Members") {
                        VStack(alignment: .leading, spacing: 0) {
                            ForEach(picked) { bot in
                                memberRow(bot) {
                                    IconButton("Remove \(bot.name)", systemImage: "xmark") { toggle(bot.id) }
                                        .disabled(saving || model.bots[groupId]?.meeting == true || members.count <= 1)
                                }
                                .transition(.opacity)
                            }
                            if adding {
                                TextField("Search bots", text: $query)
                                    .fieldBox(fill: Palette.surface)
                                    .onSubmit { if let first = candidates.first { toggle(first.id) } }
                                    .padding(.vertical, 6)
                                ForEach(candidates) { bot in
                                    Button { toggle(bot.id) } label: {
                                        memberRow(bot, dimmed: true) {
                                            Image(systemName: "plus.circle").font(.system(size: 18)).foregroundStyle(Palette.secondary)
                                        }
                                    }
                                    .buttonStyle(PressScale())
                                    .accessibilityLabel("Add \(bot.name)")
                                }
                            } else if !candidates.isEmpty {
                                Button { withAnimation(Motion.layout) { adding = true } } label: {
                                    HStack(spacing: 14) {
                                        Image(systemName: "plus").font(.system(size: 16)).foregroundStyle(Palette.secondary).frame(width: 32)
                                        Text(L10n.tr("Add Member")).foregroundStyle(Palette.secondary)
                                        Spacer(minLength: 0)
                                    }
                                    .frame(minHeight: 48)
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(PressScale())
                            }
                            Text(L10n.tr("Everyone answers in turn unless you @mention someone."))
                                .font(.caption)
                                .foregroundStyle(Palette.tertiary)
                                .padding(.top, 10)
                        }
                        .animation(Motion.layout, value: members)
                    }
                    CardSection("Computer") {
                        GroupSettingsAction(title: "Host storage", icon: "internaldrive") { storage = true }
                    }
                    .animation(Motion.layout, value: members)
                    if limits != nil {
                        CardSection("Limits", fold: "group.limits") {
                            ForEach(Limit.Key.group, id: \.self) { LimitRows(key: $0, limits: $limits) }
                        }
                        .animation(Motion.layout, value: limits)
                    }
                    if let error {
                        Text(L10n.tr(error)).font(.footnote).foregroundStyle(Palette.danger).transition(.opacity)
                    }
                    if let group = model.bots[groupId] {
                        Button(L10n.tr("Delete group chat"), role: .destructive) { confirmDelete = group }
                            .foregroundStyle(Palette.danger)
                            .buttonStyle(PressScale())
                    }
                }
                .padding(.horizontal, 14)
                .padding(.top, 14)
                .padding(.bottom, 24)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .background(Palette.background)
        .codyncSheet(isPresented: $storage) { StorageOverview() }
        .codyncSheet(isPresented: $meeting) { MeetingRoom(groupId: groupId) }
        .codyncSheet(isPresented: $tasks) { GroupTasks(groupId: groupId) }
        .codyncSheet(isPresented: $library) {
            VStack { ModalHeader("Group Library"); ScrollView { LibraryView(botId: groupId) { artifact = $0 }.padding(20) } }
                .codyncSheet(item: $artifact) { ArtifactView(target: $0) }
        }
        .codyncSheet(isPresented: $inbox) { GroupInbox(groupId: groupId) }
        .deleteBotConfirmation($confirmDelete) { dismiss() }
    }

    /// "Alice, Bob" when no name is typed.
    private var defaultName: String {
        let names = picked.map(\.name)
        return names.isEmpty ? "Name" : names.joined(separator: ", ")
    }

    private func toggle(_ id: String) {
        withAnimation(Motion.layout) {
            if members.contains(id) { members.removeAll { $0 == id } } else { members.append(id) }
        }
        query = ""
    }

    /// A member or candidate: avatar, name, and a trailing control (Grok Bot's member list).
    private func memberRow(_ bot: Bot, dimmed: Bool = false, @ViewBuilder trailing: () -> some View) -> some View {
        HStack(spacing: 14) {
            CharacterAvatar(bot: bot, size: 32, animated: false)
            Text(bot.name).foregroundStyle(dimmed ? Palette.secondary : Palette.text).lineLimit(1)
            Spacer(minLength: 0)
            trailing()
        }
        .frame(minHeight: 48)
        .contentShape(Rectangle())
    }

    private func save() {
        saving = true
        error = nil
        let typed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let finalName = typed.isEmpty ? defaultName : typed
        let about = about.trimmingCharacters(in: .whitespacesAndNewlines)
        Task {
            do {
                var draft = GroupDraft(name: finalName, description: about, members: members)
                draft.id = groupId
                draft.pinned = model.bots[groupId]?.pinned
                draft.limits = limits
                try await model.updateGroup(draft)
                dismiss()
            } catch {
                withAnimation(Motion.fade) { self.error = error.localizedDescription }
            }
            saving = false
        }
    }
}
