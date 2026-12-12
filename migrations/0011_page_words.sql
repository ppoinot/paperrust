-- Word boxes for the document viewer. One row per page, fractions of the displayed page.

create table if not exists document_page_words (
  document_id int not null references documents(id) on delete cascade,
  page int not null,
  words jsonb not null,
  primary key (document_id, page)
);
