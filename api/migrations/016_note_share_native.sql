-- Shares keep the page's own note format (mitigation rows, party, positions, tags) so a share can be reopened in the editor.
-- Add-only: old shares keep native NULL and still render from the legacy timeline column.
ALTER TABLE note_shares ADD COLUMN native TEXT;
