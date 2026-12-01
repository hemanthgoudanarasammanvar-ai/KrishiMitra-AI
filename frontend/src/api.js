
const API_BASE =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

async function request(path, options = {}) {
  const { timeoutMs = 60000, ...fetchOptions } = options;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    timeoutMs
  );

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(fetchOptions.headers || {}),
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const detail = data.detail;

      const message = Array.isArray(detail)
        ? detail.map((item) => item.msg).join(", ")
        : detail || `Request failed (${response.status})`;

      throw new Error(message);
    }

    return data;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(
        "The server took too long to respond. Please try again."
      );
    }

    if (
      error instanceof TypeError &&
      error.message.toLowerCase().includes("fetch")
    ) {
      throw new Error(
        "Cannot connect to AgriConnect server. Check that the backend is running."
      );
    }

    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export const api = {
  register: (payload) =>
    request("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  login: (payload) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  me: (token) =>
    request("/auth/me", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }),

  listCrops: (search = "") =>
    request(`/crops/?search=${encodeURIComponent(search)}`),

  createCrop: (payload, token) =>
    request("/crops/", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }),

  deleteCrop: (cropId, token) =>
    request(`/crops/${cropId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }),

  createBid: (payload, token) =>
    request("/bids/", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }),

  getMyBids: (token) =>
    request("/bids/my", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }),

  getReceivedBids: (token) =>
    request("/bids/received", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }),

  updateBidStatus: (bidId, status, token) =>
    request(`/bids/${bidId}/status`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    }),

  getNotifications: (token) =>
    request("/notifications/", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }),

  markNotificationRead: (notificationId, token) =>
    request(`/notifications/${notificationId}/read`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }),

  askAssistant: (
    question,
    token,
    language = "English",
    history = []
  ) =>
    request("/assistant/ask", {
      method: "POST",
      timeoutMs: 60000,
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        question,
        language,
        history,
      }),
    }),

  // Stage 6: Profit and Market Recommendations
  recommendMarket: (payload, token) =>
    request("/ai/recommend-market", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }),
};
