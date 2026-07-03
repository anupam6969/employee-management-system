import { useState, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import api from "../lib/api";
import { getProfileImageUrl } from "../lib/assetUrl";
import { confirmAction, notify } from "../lib/notify";

export default function ProfileImageUpload() {
  const { user, setUser } = useAuth();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileSelect = async (e) => {
    try {
      const file = e.target.files?.[0];

      if (!file) return;

      // Validate file
      if (!file.type.startsWith("image/")) {
        notify.warning("Please select an image file");
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        notify.warning("Image must be less than 5MB");
        return;
      }

      const formData = new FormData();
      formData.append("image", file);

      setUploading(true);
      const { data } = await api.post("/profile/image", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });

      notify.success("Avatar uploaded successfully.");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      // Update user context
      if (setUser && user) {
        setUser({ ...user, profileImage: data.profileImage });
      }

    } catch {
      // API errors are surfaced by the global notification interceptor.
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    try {
      const confirmed = await confirmAction({ title: "Delete profile image?", description: "Your current avatar will be permanently removed.", confirmLabel: "Delete image" });
      if (!confirmed) return;

      const { data } = await api.delete("/profile/image");

      notify.success(data.message || "Profile image deleted.");
      if (setUser && user) {
        setUser({ ...user, profileImage: null });
      }

    } catch {
      // API errors are surfaced by the global notification interceptor.
    }
  };

  const profileImageUrl = getProfileImageUrl(user);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        {profileImageUrl ? (
          <img
            src={profileImageUrl}
            alt={user?.name}
            className="w-20 h-20 rounded-full object-cover border-2 border-blue-200"
            onError={(e) => {
              e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.name}`;
            }}
          />
        ) : (
          <div className="w-20 h-20 rounded-full bg-gray-200 flex items-center justify-center">
            <span className="text-gray-400">No image</span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {uploading ? "Uploading..." : "Upload Image"}
          </button>

          {profileImageUrl && (
            <button
              onClick={handleDelete}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              Delete Image
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelect}
        className="hidden"
      />

    </div>
  );
}
