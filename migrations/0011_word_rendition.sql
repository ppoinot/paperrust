-- WordCraft keeps the word-processor file in original_bytes.
-- rendition_pdf is the PDF WordCraft exports, used for preview and OCR.
alter table documents add column if not exists rendition_pdf bytea;
alter table documents add column if not exists rendition_at timestamptz;
