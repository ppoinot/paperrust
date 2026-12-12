-- Document shares: an Authentik account (by email) or an external link.
-- The API also applies this DDL at boot (shares::ensure_schema). Applied
-- files are keyed by basename; keep this file in sync with that function.

create table if not exists document_shares (
    id serial primary key,
    document_id int not null references documents(id) on delete cascade,
    owner_id int not null references users(id) on delete cascade,
    kind text not null check (kind in ('user', 'link')),
    grantee_email text,
    token_hash bytea,
    token_prefix text,
    password_hash text,
    label text,
    expires_at timestamptz,
    revoked_at timestamptz,
    created_at timestamptz not null default now(),
    last_used_at timestamptz,
    check (
        (kind = 'user' and grantee_email is not null and token_hash is null)
        or
        (kind = 'link' and grantee_email is null and token_hash is not null)
    )
);

create unique index if not exists document_shares_token_hash
    on document_shares (token_hash) where token_hash is not null;

create unique index if not exists document_shares_user_active
    on document_shares (document_id, grantee_email)
    where kind = 'user' and revoked_at is null;

create index if not exists document_shares_owner_doc
    on document_shares (owner_id, document_id);

create index if not exists document_shares_grantee_active
    on document_shares (grantee_email)
    where kind = 'user' and revoked_at is null;
