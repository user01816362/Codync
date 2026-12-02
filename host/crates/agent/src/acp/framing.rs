//! Bound each adapter frame before allocating an untrusted, arbitrarily long line.
use anyhow::{Result, ensure};
use tokio::io::{AsyncBufRead, AsyncBufReadExt as _, AsyncReadExt as _};

pub(crate) const MAX_FRAME: usize = 32 * 1024 * 1024;
/// A JSON envelope escapes an ACP line's quotes and backslashes once more.
pub(crate) const MAX_SHIM_FRAME: usize = 2 * MAX_FRAME + 1024;

/// Keeps partial input across cancelled reads in a `select!`, like Tokio's `Lines`.
pub(crate) struct Lines<R> {
    reader: R,
    bytes: Vec<u8>,
    limit: usize,
}

impl<R: AsyncBufRead + Unpin> Lines<R> {
    pub(crate) fn new(reader: R, limit: usize) -> Self {
        Self { reader, bytes: Vec::new(), limit }
    }

    pub(crate) async fn next_line(&mut self) -> Result<Option<String>> {
        let room = self.limit.saturating_add(1).saturating_sub(self.bytes.len());
        let count = (&mut self.reader).take(room as u64).read_until(b'\n', &mut self.bytes).await?;
        ensure!(self.bytes.len() <= self.limit, "agent frame exceeds its byte limit");
        if count == 0 && self.bytes.is_empty() {
            return Ok(None);
        }
        let bytes = std::mem::take(&mut self.bytes);
        Ok(Some(String::from_utf8(bytes)?))
    }
}
