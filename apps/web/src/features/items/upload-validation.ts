export const ITEM_IMAGE_MAX_FILE_SIZE_MB = 10;
export const ITEM_IMAGE_MAX_COUNT = 10;

const ITEM_IMAGE_MAX_FILE_SIZE_BYTES = ITEM_IMAGE_MAX_FILE_SIZE_MB * 1024 * 1024;

export function validateItemImageFiles(files: File[], existingCount = 0): string | null {
  const oversizedFile = files.find((file) => file.size > ITEM_IMAGE_MAX_FILE_SIZE_BYTES);
  if (oversizedFile) {
    return `\"${oversizedFile.name}\" ist größer als ${ITEM_IMAGE_MAX_FILE_SIZE_MB} MB.`;
  }
  if (existingCount + files.length > ITEM_IMAGE_MAX_COUNT) {
    return `Pro Artikel sind maximal ${ITEM_IMAGE_MAX_COUNT} Bilder erlaubt.`;
  }
  return null;
}
