# PdfCraft 0.21.0 — crates PDF corrigées

Ces dossiers viennent de `vendor/` dans [storytold/pdfcraft](https://github.com/storytold/pdfcraft) au tag `v0.21.0` (`0ca2c549`).

PdfCraft ne compile qu'avec ces copies : les versions publiées n'ont pas les fonctions qu'il appelle (`charge_reading`, `decode_within`). Un dépendance git n'emporte pas le `[patch]` du dépôt d'origine, donc Paperrust le reprend ici.

Licence de ces crates : MIT OR Apache-2.0, comme PdfCraft. Ne pas les modifier. Pour changer de version de PdfCraft, remplacer le dossier entier par le `vendor/` du même tag et garder le tag dans `backend/Cargo.toml`.
