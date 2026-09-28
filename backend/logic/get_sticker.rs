// Public sticker page: catalog and community stickers are visible to
// everyone, private designs only to their creator (through
// GET /me/stickers/:id — this public route always runs as user 0).
let sticker = self
    .sticker_infra
    .find_one(input.id)
    .await?
    .ok_or(GetStickerUseCaseError::NotFound)?;
if sticker.visibility == "private" && sticker.creator_id != user {
    return Err(GetStickerUseCaseError::NotFound);
}
Ok(sticker)
