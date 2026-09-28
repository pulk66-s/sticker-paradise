// Hands the browser a presigned PUT URL so the image goes straight to the
// bucket. The key is chosen here, under the caller's own prefix, so a
// user can never overwrite someone else's image.
let extension = match input.content_type.as_str() {
    "image/png" => "png",
    "image/jpeg" => "jpg",
    "image/webp" => "webp",
    "image/svg+xml" => "svg",
    other => {
        return Err(RequestStickerUploadUseCaseError::UnsupportedImage(format!(
            "unsupported image type '{}' (use PNG, JPEG, WebP or SVG)",
            other
        )));
    }
};
let stamp = chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default();
let key = format!("u{}/{}.{}", user, stamp, extension);
let upload_url = self.media_infra.presigned_put_url(&key).await?;
Ok(UploadTicket { key, upload_url })
