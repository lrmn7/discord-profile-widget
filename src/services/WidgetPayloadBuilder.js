/**
 * @param {object} config The parsed widget config
 * @param {string} externalAccountId The external account ID (e.g. "EXT-12345678")
 * @param {string} [customImage] Optional custom image URL override
 * @returns {object} The widget payload for Discord PATCH
 */
export function buildWidgetPayload(config, externalAccountId, customImage) {
  const primaryImage = customImage || config.userAvatarUrl || "";
  const displayName = config.displayName || config.username || "User";

  const dynamic = [
    { type: 1, name: "name", value: displayName },
    { type: 1, name: "sub01", value: config.username || "user" },
  ];

  if (primaryImage) {
    dynamic.push({ type: 3, name: "primary_image", value: { url: primaryImage } });
    dynamic.push({ type: 3, name: "preview_icon", value: { url: primaryImage } });
    dynamic.push({ type: 3, name: "preview_image", value: { url: primaryImage } });
  }

  dynamic.push({ type: 1, name: "preview_value", value: "Custom widget" });
  dynamic.push({ type: 1, name: "mini_text", value: config.miniText || "" });
  dynamic.push({ type: 1, name: "activity_text", value: config.activityText || "" });

  const fields = config.fields || [];
  const maxFields = Math.min(config.fieldCount || 6, fields.length);

  for (let i = 0; i < maxFields; i++) {
    const f = fields[i];
    dynamic.push({ type: 1, name: `f${i}`, value: f.value || "—" });
    dynamic.push({ type: 1, name: `f${i}l`, value: f.label || `Field ${i + 1}` });
    
    if (f.iconUrl) {
      dynamic.push({ type: 3, name: `f${i}i`, value: { url: f.iconUrl } });
    }
  }

  return {
    username: config.username || "User",
    metadata: null,
    data: {
      dynamic: dynamic,
    },
    data_trusted: true,
    connection_visible: true
  };
}
