// A user-made sticker: private (only its creator can order it) or
// published to the community tab. The catalog is admin-only, and the
// image must be one this user uploaded (see request_upload.rs).
let title = input.title.trim().to_string();
if title.is_empty() || title.len() > 80 {
    return Err(CreateStickerUseCaseError::InvalidSticker("title must be 1 to 80 characters".to_string()));
}
if input.visibility != "private" && input.visibility != "community" {
    return Err(CreateStickerUseCaseError::InvalidSticker(
        "visibility must be 'private' or 'community'".to_string(),
    ));
}
if !input.image_key.starts_with(&format!("u{}/", user)) {
    return Err(CreateStickerUseCaseError::InvalidSticker("unknown image".to_string()));
}
let sticker = Sticker {
    id: 0,
    creator_id: user,
    title,
    description: input.description.trim().to_string(),
    image_key: input.image_key,
    visibility: input.visibility,
    // Community designs are sold at print cost for now (size + material);
    // creator royalties come with the marketplace phase.
    base_price: rust_decimal::Decimal::ZERO,
    created_at: chrono::Utc::now(),
};
Ok(self.sticker_infra.save_one(sticker).await?)
