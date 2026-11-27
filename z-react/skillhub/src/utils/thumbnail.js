import { notify } from "../components/ui/notify";

export function processThumbnailFile(file) {
  return new Promise((resolve) => {
    if (!file) {
      resolve(null);
      return;
    }

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      notify.error("Please select a JPG or PNG image.");
      resolve(null);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      notify.error("Image size must be below 5 MB.");
      resolve(null);
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const image = new Image();

      image.onload = () => {
        const scale = Math.min(1, 900 / image.width, 600 / image.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));

        const context = canvas.getContext("2d");
        if (!context) {
          notify.error("Unable to process image.");
          resolve(null);
          return;
        }

        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        const compressedImage = canvas.toDataURL("image/jpeg", 0.72);
        if (compressedImage.length > 650000) {
          notify.error("Image is too large to store (max ~650 KB).");
          resolve(null);
          return;
        }

        resolve(compressedImage);
      };

      image.onerror = () => {
        notify.error("Unable to read the selected image.");
        resolve(null);
      };

      image.src = String(reader.result || "");
    };

    reader.onerror = () => {
      notify.error("Image upload failed.");
      resolve(null);
    };

    reader.readAsDataURL(file);
  });
}

export function isHttpUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
