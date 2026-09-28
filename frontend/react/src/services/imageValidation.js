const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 4000;

const PROPERTY_IMAGE_RULES = {
  jpg: ["image/jpeg", "image/jpg"],
  jpeg: ["image/jpeg", "image/jpg"],
  png: ["image/png"],
  webp: ["image/webp"],
  heic: ["image/heic", "image/heic-sequence"],
  heif: ["image/heif", "image/heif-sequence"],
};

const PROFILE_IMAGE_RULES = {
  jpg: ["image/jpeg", "image/jpg"],
  jpeg: ["image/jpeg", "image/jpg"],
  png: ["image/png"],
  webp: ["image/webp"],
};

const IMAGE_LABELS = {
  property: "JPG, PNG, WebP, HEIC, or HEIF",
  profile: "JPG, PNG, or WebP",
};

const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "mif1", "msf1"]);
const validationCache = new WeakMap();

export const PROPERTY_IMAGE_ACCEPT =
  "image/jpeg,image/jpg,image/png,image/webp,image/heic,image/heif";

export const PROFILE_IMAGE_ACCEPT =
  "image/jpeg,image/jpg,image/png,image/webp";

function getRules(uploadType) {
  if (uploadType === "property") return PROPERTY_IMAGE_RULES;
  if (uploadType === "profile") return PROFILE_IMAGE_RULES;
  return null;
}

function getExtension(file) {
  if (typeof file.name !== "string") return "";
  const separatorIndex = file.name.lastIndexOf(".");
  if (separatorIndex < 0) return "";
  return file.name.slice(separatorIndex + 1).toLowerCase();
}

function startsWith(bytes, signature) {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

function matchesAscii(bytes, offset, value) {
  if (bytes.length < offset + value.length) return false;
  return value
    .split("")
    .every((character, index) => bytes[offset + index] === character.charCodeAt(0));
}

async function hasImageSignature(file, extension) {
  let bytes;

  try {
    bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  } catch {
    return false;
  }

  if (extension === "jpg" || extension === "jpeg") {
    return startsWith(bytes, [0xff, 0xd8, 0xff]);
  }

  if (extension === "png") {
    return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  }

  if (extension === "webp") {
    return matchesAscii(bytes, 0, "RIFF") && matchesAscii(bytes, 8, "WEBP");
  }

  if (extension === "heic" || extension === "heif") {
    if (!matchesAscii(bytes, 4, "ftyp")) return false;

    for (let offset = 8; offset + 4 <= bytes.length; offset += 4) {
      const brand = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      ).toLowerCase();
      if (HEIF_BRANDS.has(brand)) return true;
    }
  }

  return false;
}

function getImageDimensions(file) {
  return new Promise((resolve) => {
    const ImageConstructor = globalThis.Image;
    const UrlConstructor = globalThis.URL;

    if (
      typeof ImageConstructor !== "function" ||
      typeof UrlConstructor?.createObjectURL !== "function"
    ) {
      resolve(null);
      return;
    }

    let objectUrl;
    try {
      objectUrl = UrlConstructor.createObjectURL(file);
    } catch {
      resolve(null);
      return;
    }

    const image = new ImageConstructor();
    const finish = (dimensions) => {
      UrlConstructor.revokeObjectURL(objectUrl);
      resolve(dimensions);
    };

    image.onload = () => {
      finish({
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    };
    image.onerror = () => finish(null);

    try {
      image.src = objectUrl;
    } catch {
      finish(null);
    }
  });
}

async function validateImage(file, uploadType) {
  const rules = getRules(uploadType);
  const label = IMAGE_LABELS[uploadType] || IMAGE_LABELS.property;
  const fileName = file && typeof file.name === "string" && file.name
    ? file.name
    : "This file";

  if (!rules || !file || typeof file !== "object") {
    return "The selected file could not be validated.";
  }

  const extension = getExtension(file);
  const allowedMimeTypes = rules[extension];

  if (!allowedMimeTypes) {
    return `"${fileName}" must be a ${label} image.`;
  }

  if (
    typeof file.type !== "string" ||
    !allowedMimeTypes.includes(file.type.toLowerCase())
  ) {
    return `"${fileName}" has an invalid image file type.`;
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return `"${fileName}" is empty or invalid.`;
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return `"${fileName}" exceeds the 5MB limit.`;
  }

  if (!(await hasImageSignature(file, extension))) {
    return `"${fileName}" is not a valid or readable image.`;
  }

  const isHeif = extension === "heic" || extension === "heif";
  const dimensions = await getImageDimensions(file);

  if (dimensions) {
    if (dimensions.width < 1 || dimensions.height < 1) {
      return `"${fileName}" has invalid image dimensions.`;
    }

    if (
      dimensions.width > MAX_IMAGE_DIMENSION ||
      dimensions.height > MAX_IMAGE_DIMENSION
    ) {
      return `"${fileName}" must be no larger than 4000 × 4000 pixels.`;
    }
  } else if (!isHeif) {
    return `"${fileName}" is not a valid or readable image.`;
  }

  return null;
}

export async function validateImageFile(file, uploadType) {
  if (!file || typeof file !== "object") {
    return "The selected file could not be validated.";
  }

  const cachedValidation = validationCache.get(file);
  if (cachedValidation && Object.hasOwn(cachedValidation, uploadType)) {
    return cachedValidation[uploadType];
  }

  const error = await validateImage(file, uploadType);
  validationCache.set(file, {
    ...cachedValidation,
    [uploadType]: error,
  });
  return error;
}

export async function validateImageFiles(files, uploadType) {
  if (!Array.isArray(files)) {
    return {
      validFiles: [],
      errors: ["The selected files could not be validated."],
    };
  }

  const results = await Promise.all(
    files.map(async (file) => ({
      file,
      error: await validateImageFile(file, uploadType),
    }))
  );

  return {
    validFiles: results.filter((result) => !result.error).map((result) => result.file),
    errors: results
      .map((result) => result.error)
      .filter((error) => Boolean(error)),
  };
}
