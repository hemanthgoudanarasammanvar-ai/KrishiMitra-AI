import "./AgriConnectDashboard.css";
import React, { useEffect, useRef, useState } from "react";
import { api } from "./api";

const emptyForm = {
  full_name: "",
  email: "",
  password: "",
  role: "farmer",
  preferred_language: "Kannada",
};

const emptyCropForm = {
  crop_name: "",
  category: "Vegetables",
  quantity_kg: "",
  expected_price_per_kg: "",
  location: "",
  quality: "Grade A",
  description: "",
};

const emptyBidForm = {
  offered_price_per_kg: "",
  quantity_kg: "",
  message: "",
};

const emptyMarketOffer = {
  market_name: "",
  price_per_kg: "",
  transport_cost: "0",
  other_cost: "0",
};

export default function App() {
  const [mode, setMode] = useState("register");
  const [form, setForm] = useState(emptyForm);
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() =>
    localStorage.getItem("agri_token")
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [crops, setCrops] = useState([]);
  const [cropForm, setCropForm] = useState(emptyCropForm);
  const [cropBusy, setCropBusy] = useState(false);
  const [cropError, setCropError] = useState("");
  const [cropNotice, setCropNotice] = useState("");
  const [search, setSearch] = useState("");

  // Bidding states
  const [myBids, setMyBids] = useState([]);
  const [receivedBids, setReceivedBids] = useState([]);
  const [selectedCrop, setSelectedCrop] = useState(null);
  const [bidForm, setBidForm] = useState(emptyBidForm);
  const [bidBusy, setBidBusy] = useState(false);
  const [bidError, setBidError] = useState("");
  const [bidNotice, setBidNotice] = useState("");
  const [statusBusy, setStatusBusy] = useState(null);

  // Notification center
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationError, setNotificationError] = useState("");

  // AI Assistant states
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantError, setAssistantError] = useState("");
  const [assistantLanguage, setAssistantLanguage] = useState("English");
  const [assistantMode, setAssistantMode] = useState("text");
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef(null);

  // Stage 6: Profit and Market Recommendation states
  const [recommendCropId, setRecommendCropId] = useState("");
  const [recommendQuantity, setRecommendQuantity] = useState("");
  const [labourCost, setLabourCost] = useState("0");
  const [packagingCost, setPackagingCost] = useState("0");
  const [additionalCost, setAdditionalCost] = useState("0");

  const [marketOffers, setMarketOffers] = useState([
    { ...emptyMarketOffer },
  ]);

  const [recommendation, setRecommendation] = useState(null);
  const [recommendBusy, setRecommendBusy] = useState(false);
  const [recommendError, setRecommendError] = useState("");

  // Load notifications
  async function loadNotifications() {
    if (!token || !user) return;

    try {
      const result = await api.getNotifications(token);
      setNotifications(result.notifications || []);
      setUnreadCount(result.unread_count || 0);
      setNotificationError("");
    } catch (err) {
      setNotificationError(err.message);
    }
  }

  // Mark notification as read
  async function handleMarkNotificationRead(notificationId) {
    try {
      await api.markNotificationRead(notificationId, token);
      await loadNotifications();
    } catch (err) {
      setNotificationError(err.message);
    }
  }

  // Speak Gemini answer in voice mode
  function speakAnswer(text) {
    if (!("speechSynthesis" in window)) {
      setAssistantError(
        "Voice output is not supported in this browser."
      );
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);

    const voiceLanguages = {
      English: "en-IN",
      Kannada: "kn-IN",
      Hindi: "hi-IN",
    };

    utterance.lang =
      voiceLanguages[assistantLanguage] || "en-IN";

    utterance.rate = 0.95;
    utterance.pitch = 1;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  }

  // Send question to Gemini
  async function handleAskAssistant(event, suppliedQuestion = null) {
    if (event) event.preventDefault();

    const question = (
      suppliedQuestion ?? assistantQuestion
    ).trim();

    if (!question || !token || assistantBusy) return;

    setAssistantBusy(true);
    setAssistantError("");

    const history = assistantMessages
      .slice(-10)
      .map((message) => ({
        role: message.role,
        content: message.text,
      }))
      .filter(
        (message) =>
          message.role === "user" ||
          message.role === "assistant"
      );

    setAssistantMessages((previous) => [
      ...previous,
      { role: "user", text: question },
    ]);

    setAssistantQuestion("");

    try {
      const result = await api.askAssistant(
        question,
        token,
        assistantLanguage,
        history
      );

      const answer =
        result.answer || "No answer was returned.";

      setAssistantMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: answer,
          source: result.source,
        },
      ]);

      if (assistantMode === "voice") {
        speakAnswer(answer);
      }
    } catch (err) {
      setAssistantError(err.message);

      setAssistantMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text:
            "Sorry, I could not process your question. Please try again.",
        },
      ]);
    } finally {
      setAssistantBusy(false);
    }
  }

  // Start microphone recognition
  function startVoiceAssistant() {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setAssistantError(
        "Speech recognition is unavailable. Please use Google Chrome or Microsoft Edge."
      );
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    if (assistantBusy) return;

    stopSpeaking();
    setAssistantError("");

    const recognition = new SpeechRecognition();

    const voiceLanguages = {
      English: "en-IN",
      Kannada: "kn-IN",
      Hindi: "hi-IN",
    };

    recognition.lang =
      voiceLanguages[assistantLanguage] || "en-IN";

    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event) => {
      const transcript =
        event.results[0][0].transcript;

      setAssistantQuestion(transcript);
      handleAskAssistant(null, transcript);
    };

    recognition.onerror = (event) => {
      setIsListening(false);

      if (
        event.error !== "no-speech" &&
        event.error !== "aborted"
      ) {
        setAssistantError(
          "Microphone error: " +
            event.error +
            ". Please check your microphone permission."
        );
      }
    };

    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (err) {
      setIsListening(false);
      setAssistantError(
        "Could not start the microphone. Please try again."
      );
    }
  }

  // Stop voice output
  function stopSpeaking() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    setIsSpeaking(false);
  }

  // Clean up voice services
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }

      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Restore signed-in user
  useEffect(() => {
    if (!token) return;

    api.me(token)
      .then(setUser)
      .catch(() => {
        localStorage.removeItem("agri_token");
        setToken(null);
        setUser(null);
      });
  }, [token]);

  // Load marketplace listings
  async function loadCrops(searchTerm = "") {
    try {
      setCropError("");
      const result = await api.listCrops(searchTerm);
      setCrops(result);
    } catch (err) {
      setCropError(err.message);
    }
  }

  // Load bids
  async function loadBids() {
    if (!token || !user) return;

    try {
      if (user.role === "buyer") {
        const result = await api.getMyBids(token);
        setMyBids(result);
      } else if (user.role === "farmer") {
        const result = await api.getReceivedBids(token);
        setReceivedBids(result);
      }
    } catch (err) {
      setBidError(err.message);
    }
  }

  useEffect(() => {
    if (user) {
      loadCrops();
      loadBids();
      loadNotifications();
    }
  }, [user]);

  // Refresh notifications every 5 seconds
  useEffect(() => {
    if (!user || !token) return;

    const notificationTimer = window.setInterval(() => {
      loadNotifications();
    }, 5000);

    return () => window.clearInterval(notificationTimer);
  }, [user, token]);

  function update(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function updateCrop(field, value) {
    setCropForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function updateBid(field, value) {
    setBidForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // Register or login
  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const payload =
        mode === "register"
          ? form
          : {
              email: form.email,
              password: form.password,
            };

      const result =
        mode === "register"
          ? await api.register(payload)
          : await api.login(payload);

      localStorage.setItem("agri_token", result.access_token);
      setToken(result.access_token);
      setUser(result.user);

      setNotice(
        mode === "register"
          ? "Your account is ready."
          : "Welcome back."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // Publish crop
  async function handleCreateCrop(event) {
    event.preventDefault();
    setCropBusy(true);
    setCropError("");
    setCropNotice("");

    try {
      const payload = {
        ...cropForm,
        quantity_kg: Number(cropForm.quantity_kg),
        expected_price_per_kg: Number(
          cropForm.expected_price_per_kg
        ),
      };

      await api.createCrop(payload, token);

      setCropForm(emptyCropForm);
      setCropNotice(
        "Your crop listing was published successfully."
      );

      await loadCrops(search);
    } catch (err) {
      setCropError(err.message);
    } finally {
      setCropBusy(false);
    }
  }

  // Delete crop
  async function handleDeleteCrop(cropId) {
    if (
      !window.confirm(
        "Are you sure you want to delete this listing?"
      )
    ) {
      return;
    }

    try {
      setCropError("");
      await api.deleteCrop(cropId, token);
      setCropNotice("Crop listing deleted.");
      await loadCrops(search);
    } catch (err) {
      setCropError(err.message);
    }
  }

  // Open bid form
  function openBidForm(crop) {
    setSelectedCrop(crop);

    setBidForm({
      offered_price_per_kg: String(
        crop.expected_price_per_kg
      ),
      quantity_kg: "",
      message: "",
    });

    setBidError("");
    setBidNotice("");
  }

  // Submit buyer bid
  async function handleCreateBid(event) {
    event.preventDefault();

    if (!selectedCrop) return;

    setBidBusy(true);
    setBidError("");
    setBidNotice("");

    try {
      const payload = {
        crop_id: selectedCrop.id,
        offered_price_per_kg: Number(
          bidForm.offered_price_per_kg
        ),
        quantity_kg: Number(bidForm.quantity_kg),
        message: bidForm.message,
      };

      await api.createBid(payload, token);

      setBidNotice(
        "Your bid has been submitted successfully!"
      );

      setSelectedCrop(null);
      setBidForm(emptyBidForm);

      await loadBids();
    } catch (err) {
      setBidError(err.message);
    } finally {
      setBidBusy(false);
    }
  }

  // Accept or reject a bid
  async function handleBidStatus(bidId, status) {
    setStatusBusy(bidId);
    setBidError("");
    setBidNotice("");

    try {
      await api.updateBidStatus(bidId, status, token);

      setBidNotice(
        status === "accepted"
          ? "Bid accepted successfully."
          : "Bid rejected successfully."
      );

      await Promise.all([
        loadBids(),
        loadCrops(search),
      ]);
    } catch (err) {
      setBidError(err.message);
    } finally {
      setStatusBusy(null);
    }
  }

  // Stage 6: Update a market offer
  function updateMarketOffer(index, field, value) {
    setMarketOffers((previous) =>
      previous.map((offer, i) =>
        i === index
          ? { ...offer, [field]: value }
          : offer
      )
    );
  }

  // Stage 6: Add another market
  function addMarketOffer() {
    setMarketOffers((previous) => [
      ...previous,
      { ...emptyMarketOffer },
    ]);
  }

  // Stage 6: Remove a market
  function removeMarketOffer(index) {
    setMarketOffers((previous) =>
      previous.filter((_, i) => i !== index)
    );
  }

  // Stage 6: Calculate profit and compare markets
  async function handleRecommendMarket(event) {
    event.preventDefault();

    setRecommendBusy(true);
    setRecommendError("");
    setRecommendation(null);

    try {
      const quantity = Number(recommendQuantity);

      if (!recommendCropId) {
        throw new Error("Please select a crop.");
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new Error("Enter a valid selling quantity.");
      }

      const selectedCropForAnalysis = myCrops.find(
        (crop) => crop.id === Number(recommendCropId)
      );

      if (!selectedCropForAnalysis) {
        throw new Error("Please select one of your active crops.");
      }

      if (quantity > Number(selectedCropForAnalysis.quantity_kg)) {
        throw new Error(
          `Quantity cannot exceed ${selectedCropForAnalysis.quantity_kg} kg.`
        );
      }

      const costs = [
        labourCost,
        packagingCost,
        additionalCost,
        ...marketOffers.flatMap((offer) => [
          offer.transport_cost,
          offer.other_cost,
        ]),
      ];

      if (
        costs.some(
          (value) =>
            value === "" ||
            !Number.isFinite(Number(value)) ||
            Number(value) < 0
        )
      ) {
        throw new Error(
          "Please enter valid non-negative expense values."
        );
      }

      const markets = marketOffers
        .filter(
          (offer) =>
            offer.market_name.trim() &&
            Number(offer.price_per_kg) > 0
        )
        .map((offer) => ({
          market_name: offer.market_name.trim(),
          price_per_kg: Number(offer.price_per_kg),
          transport_cost: Number(offer.transport_cost || 0),
          other_cost: Number(offer.other_cost || 0),
        }));

      const incompleteOffer = marketOffers.some(
        (offer) =>
          (offer.market_name.trim() && Number(offer.price_per_kg) <= 0) ||
          (!offer.market_name.trim() && Number(offer.price_per_kg) > 0)
      );

      if (incompleteOffer) {
        throw new Error(
          "For each market offer, enter both the market name and a valid price."
        );
      }

      const payload = {
        crop_id: Number(recommendCropId),
        quantity_kg: quantity,
        labour_cost: Number(labourCost || 0),
        packaging_cost: Number(packagingCost || 0),
        other_cost: Number(additionalCost || 0),
        markets,
      };

      const result = await api.recommendMarket(payload, token);

      setRecommendation(result);
    } catch (err) {
      setRecommendError(err.message);
    } finally {
      setRecommendBusy(false);
    }
  }

  // Logout
  function logout() {
    stopSpeaking();

    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }

    setIsListening(false);

    localStorage.removeItem("agri_token");
    setToken(null);
    setUser(null);
    setCrops([]);
    setMyBids([]);
    setReceivedBids([]);
    setNotifications([]);
    setUnreadCount(0);
    setShowNotifications(false);
    setSelectedCrop(null);
    setForm(emptyForm);
    setCropForm(emptyCropForm);
    setNotice("");
    setBidNotice("");
    setAssistantMessages([]);
    setAssistantQuestion("");
    setAssistantError("");
    setAssistantMode("text");

    // Reset Stage 6
    setRecommendCropId("");
    setRecommendQuantity("");
    setLabourCost("0");
    setPackagingCost("0");
    setAdditionalCost("0");
    setMarketOffers([{ ...emptyMarketOffer }]);
    setRecommendation(null);
    setRecommendError("");
  }

  // Authentication screen
  if (!user) {
    return (
      <main className="auth-layout">
        <section className="hero-panel">
          <div className="hero-content">
            <a className="brand brand-light" href="#">
              <span className="brand-mark">✳</span> AgriConnect{" "}
              <b>AI</b>
            </a>

            <div className="hero-copy">
              <p className="eyebrow light-eyebrow">
                A SMARTER WAY TO TRADE
              </p>

              <h1>
                Better markets.
                <br />
                <em>Fairer opportunities.</em>
              </h1>

              <p>
                Connect directly with agricultural buyers, discover
                market opportunities and make informed selling
                decisions.
              </p>
            </div>

            <div className="hero-bottom">
              <span>🌾</span>
              <span>
                Direct trade · Transparent bids · Smarter insights
              </span>
            </div>
          </div>
        </section>

        <section className="form-panel">
          <div className="form-wrap">
            <p className="eyebrow">
              WELCOME TO AGRICONNECT AI
            </p>

            <h2>
              {mode === "register"
                ? "Create your account"
                : "Welcome back"}
            </h2>

            <p className="muted">
              {mode === "register"
                ? "Join the marketplace. Farmer registration is free."
                : "Sign in to continue to your workspace."}
            </p>

            <div className="mode-switch">
              <button
                className={mode === "register" ? "active" : ""}
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
              >
                Register
              </button>

              <button
                className={mode === "login" ? "active" : ""}
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
              >
                Sign in
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              {mode === "register" && (
                <label>
                  Full name
                  <input
                    required
                    minLength="2"
                    value={form.full_name}
                    onChange={(e) =>
                      update("full_name", e.target.value)
                    }
                    placeholder="Enter your full name"
                  />
                </label>
              )}

              <label>
                Email address
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) =>
                    update("email", e.target.value)
                  }
                  placeholder="you@example.com"
                />
              </label>

              <label>
                Password
                <input
                  required
                  minLength="8"
                  type="password"
                  value={form.password}
                  onChange={(e) =>
                    update("password", e.target.value)
                  }
                  placeholder="At least 8 characters"
                />
              </label>

              {mode === "register" && (
                <>
                  <label>
                    I am joining as
                    <select
                      value={form.role}
                      onChange={(e) =>
                        update("role", e.target.value)
                      }
                    >
                      <option value="farmer">Farmer</option>
                      <option value="buyer">Buyer</option>
                    </select>
                  </label>

                  <label>
                    Preferred language
                    <select
                      value={form.preferred_language}
                      onChange={(e) =>
                        update("preferred_language", e.target.value)
                      }
                    >
                      <option>Kannada</option>
                      <option>English</option>
                      <option>Hindi</option>
                    </select>
                  </label>
                </>
              )}

              {error && (
                <div className="alert error">{error}</div>
              )}

              {notice && (
                <div className="alert success">{notice}</div>
              )}

              <button
                className="button button-primary submit-button"
                disabled={busy}
              >
                {busy
                  ? "Please wait..."
                  : mode === "register"
                    ? "Create free account"
                    : "Sign in"}
                <span>→</span>
              </button>
            </form>

            <p className="fine-print">
              By continuing, you agree to use the platform
              responsibly. This is a hackathon development
              prototype.
            </p>
          </div>
        </section>
      </main>
    );
  }

  const isFarmer = user.role === "farmer";

  const myCrops = crops.filter(
    (crop) => crop.farmer_id === user.id
  );

  const pendingReceivedBids = receivedBids.filter(
    (bid) => bid.status === "pending"
  );

  // Signed-in dashboard
  return (
    <main className="app-shell">
      <header
        className="topbar"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "14px",
          flexWrap: "wrap",
        }}
      >
        <a className="brand" href="#">
          <span className="brand-mark">✳</span> AgriConnect{" "}
          <b>AI</b>
        </a>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            position: "relative",
          }}
        >
          <button
            className="button button-outline"
            type="button"
            onClick={() => {
              setShowNotifications((current) => !current);
              loadNotifications();
            }}
            aria-label="Open notifications"
            style={{ position: "relative" }}
          >
            🔔 Notifications

            {unreadCount > 0 && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minWidth: "20px",
                  height: "20px",
                  marginLeft: "7px",
                  padding: "0 5px",
                  borderRadius: "999px",
                  background: "#dc2626",
                  color: "#fff",
                  fontSize: "12px",
                  fontWeight: 700,
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          <button
            className="button button-outline"
            onClick={logout}
          >
            Sign out
          </button>

          {showNotifications && (
            <section
              className="panel"
              style={{
                position: "absolute",
                top: "calc(100% + 10px)",
                right: 0,
                zIndex: 20,
                width: "min(380px, calc(100vw - 32px))",
                maxHeight: "420px",
                overflowY: "auto",
                boxShadow: "0 12px 35px rgba(0,0,0,0.16)",
                background: "#fff",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <h2 style={{ margin: 0 }}>Notifications</h2>

                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => setShowNotifications(false)}
                >
                  Close
                </button>
              </div>

              {notificationError && (
                <div
                  className="alert error"
                  style={{ marginTop: "12px" }}
                >
                  {notificationError}
                </div>
              )}

              {notifications.length === 0 ? (
                <p className="muted" style={{ marginTop: "14px" }}>
                  No notifications yet. New bid activity will
                  appear here.
                </p>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gap: "10px",
                    marginTop: "14px",
                  }}
                >
                  {notifications.map((notification) => (
                    <article
                      key={notification.id}
                      style={{
                        padding: "12px",
                        borderRadius: "10px",
                        border: "1px solid #e5e7eb",
                        background: notification.is_read
                          ? "#fff"
                          : "#eff6ff",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: "8px",
                        }}
                      >
                        <strong>{notification.title}</strong>

                        {!notification.is_read && (
                          <span
                            style={{
                              color: "#2563eb",
                              fontSize: "12px",
                              fontWeight: 700,
                            }}
                          >
                            NEW
                          </span>
                        )}
                      </div>

                      <p
                        style={{
                          margin: "7px 0",
                          fontSize: "14px",
                        }}
                      >
                        {notification.message}
                      </p>

                      <small className="muted">
                        {new Date(
                          notification.created_at
                        ).toLocaleString()}
                      </small>

                      {!notification.is_read && (
                        <div style={{ marginTop: "9px" }}>
                          <button
                            type="button"
                            className="button button-outline"
                            onClick={() =>
                              handleMarkNotificationRead(
                                notification.id
                              )
                            }
                          >
                            Mark as read
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}

              <button
                type="button"
                className="button button-outline"
                style={{ marginTop: "12px", width: "100%" }}
                onClick={loadNotifications}
              >
                Refresh notifications
              </button>
            </section>
          )}
        </div>
      </header>

      <section className="welcome">
        <div>
          <p className="eyebrow">
            YOUR AGRICULTURAL MARKETPLACE
          </p>

          <h1>
            Welcome, {user.full_name.split(" ")[0]}.
          </h1>

          <p className="muted">
            Your {user.role} workspace is ready. Explore the
            live crop marketplace.
          </p>
        </div>

        <span className="role-pill">
          {isFarmer ? "🌱 Farmer account" : "🛒 Buyer account"}
        </span>
      </section>

      {/* Dashboard statistics */}
      <section className="stat-grid">
        {(isFarmer
          ? [
              [String(myCrops.length), "Your active crop listings"],
              [
                String(pendingReceivedBids.length),
                "Incoming pending bids",
              ],
              [
                String(
                  receivedBids.filter(
                    (bid) => bid.status === "accepted"
                  ).length
                ),
                "Accepted bids",
              ],
            ]
          : [
              [String(crops.length), "Available listings"],
              [String(myBids.length), "Bids placed"],
              [
                String(
                  myBids.filter(
                    (bid) => bid.status === "accepted"
                  ).length
                ),
                "Accepted bids",
              ],
            ]
        ).map(([value, label]) => (
          <article className="stat-card" key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </article>
        ))}
      </section>

      {/* AI Agricultural Assistant */}
      <section
        className="panel"
        style={{ marginBottom: "24px" }}
      >
        <div>
          <h2>🤖 AgriConnect AI Assistant</h2>

          <p className="muted">
            Ask questions about available crops, prices,
            quantities and marketplace opportunities.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            gap: "10px",
            marginTop: "18px",
            marginBottom: "16px",
          }}
        >
          <button
            type="button"
            className={
              assistantMode === "text"
                ? "button button-primary"
                : "button button-outline"
            }
            onClick={() => {
              stopSpeaking();
              setAssistantMode("text");
              setAssistantError("");
            }}
            style={{ flex: 1 }}
          >
            ⌨️ Text
          </button>

          <button
            type="button"
            className={
              assistantMode === "voice"
                ? "button button-primary"
                : "button button-outline"
            }
            onClick={() => {
              setAssistantMode("voice");
              setAssistantError("");
            }}
            style={{ flex: 1 }}
          >
            🎤 Voice
          </button>
        </div>

        <label>
          Assistant language
          <select
            value={assistantLanguage}
            onChange={(e) =>
              setAssistantLanguage(e.target.value)
            }
          >
            <option value="English">English</option>
            <option value="Kannada">ಕನ್ನಡ (Kannada)</option>
            <option value="Hindi">हिन्दी (Hindi)</option>
          </select>
        </label>

        <div
          style={{
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            padding: "16px",
            minHeight: "150px",
            maxHeight: "350px",
            overflowY: "auto",
            marginTop: "16px",
          }}
        >
          {assistantMessages.length === 0 && (
            <div className="muted">
              <p>Welcome! How can I help you today?</p>
              <p>Try asking:</p>

              <ul>
                <li>Show me available crops</li>
                <li>What is the price of Capsicum?</li>
                <li>Show me the highest bid</li>
                <li>Give me farming advice</li>
              </ul>
            </div>
          )}

          <div
            style={{
              display: "grid",
              gap: "12px",
            }}
          >
            {assistantMessages.map((message, index) => (
              <div
                key={index}
                style={{
                  justifySelf:
                    message.role === "user" ? "end" : "start",
                  maxWidth: "90%",
                  padding: "12px 15px",
                  borderRadius: "12px",
                  background:
                    message.role === "user"
                      ? "#dcfce7"
                      : "#ffffff",
                  border: "1px solid #e2e8f0",
                  whiteSpace: "pre-wrap",
                  lineHeight: 1.6,
                }}
              >
                <strong>
                  {message.role === "user"
                    ? "You"
                    : "AgriConnect AI"}
                </strong>

                <p style={{ margin: "6px 0 0" }}>
                  {message.text}
                </p>

                {message.source && (
                  <small className="muted">
                    Source: {message.source}
                  </small>
                )}
              </div>
            ))}
          </div>

          {assistantBusy && (
            <p className="muted">
              AgriConnect AI is thinking...
            </p>
          )}
        </div>

        {assistantError && (
          <div
            className="alert error"
            style={{ marginTop: "12px" }}
          >
            {assistantError}
          </div>
        )}

        {assistantMode === "text" && (
          <form
            onSubmit={handleAskAssistant}
            style={{
              display: "flex",
              gap: "10px",
              marginTop: "14px",
              flexWrap: "wrap",
            }}
          >
            <input
              type="text"
              value={assistantQuestion}
              onChange={(e) =>
                setAssistantQuestion(e.target.value)
              }
              placeholder="Type your question here..."
              maxLength="1000"
              required
              style={{
                flex: "1",
                minWidth: "180px",
              }}
            />

            <button
              type="submit"
              className="button button-primary"
              disabled={
                assistantBusy || !assistantQuestion.trim()
              }
            >
              {assistantBusy ? "Thinking..." : "Send →"}
            </button>
          </form>
        )}

        {assistantMode === "voice" && (
          <div
            style={{
              display: "flex",
              gap: "10px",
              flexWrap: "wrap",
              marginTop: "14px",
            }}
          >
            <button
              type="button"
              className="button button-primary"
              onClick={startVoiceAssistant}
              disabled={assistantBusy}
              style={{ flex: 1 }}
            >
              {isListening
                ? "🎙️ Listening..."
                : "🎤 Start Speaking"}
            </button>

            <button
              type="button"
              className="button button-outline"
              onClick={stopSpeaking}
              disabled={!isSpeaking}
            >
              Stop Voice
            </button>
          </div>
        )}

        <p className="fine-print">
          {assistantMode === "voice"
            ? "Speak your question. AgriConnect AI will respond with text and voice in this same conversation."
            : "Type your question. AgriConnect AI will respond in this conversation."}
        </p>
      </section>

      {/* Stage 6: Profit and Market Recommendations */}
      {isFarmer && (
        <section
          className="panel"
          style={{ marginBottom: "24px" }}
        >
          <h2>📊 Profit & Market Recommendations</h2>

          <p className="muted">
            Compare market offers and existing buyer bids to
            identify the option with the highest estimated
            net profit.
          </p>

          {myCrops.length === 0 ? (
            <div className="alert error">
              Publish an active crop listing before using
              the profit and market recommendation tool.
            </div>
          ) : (
            <form onSubmit={handleRecommendMarket}>
              <label>
                Select your crop
                <select
                  required
                  value={recommendCropId}
                  onChange={(e) => {
                    setRecommendCropId(e.target.value);
                    setRecommendation(null);
                    setRecommendError("");
                  }}
                >
                  <option value="">Choose a crop</option>

                  {myCrops.map((crop) => (
                    <option key={crop.id} value={crop.id}>
                      {crop.crop_name} — {crop.quantity_kg} kg
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Quantity to sell (kg)
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={recommendQuantity}
                  onChange={(e) => {
                    setRecommendQuantity(e.target.value);
                    setRecommendation(null);
                  }}
                  placeholder="Enter quantity"
                />
              </label>

              <h3>Estimated expenses (₹)</h3>

              <label>
                Labour cost
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={labourCost}
                  onChange={(e) => {
                    setLabourCost(e.target.value);
                    setRecommendation(null);
                  }}
                />
              </label>

              <label>
                Packaging cost
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={packagingCost}
                  onChange={(e) => {
                    setPackagingCost(e.target.value);
                    setRecommendation(null);
                  }}
                />
              </label>

              <label>
                Other expenses
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={additionalCost}
                  onChange={(e) => {
                    setAdditionalCost(e.target.value);
                    setRecommendation(null);
                  }}
                />
              </label>

              <h3>Market offers</h3>

              <p className="muted">
                Enter prices and expenses offered by different
                markets. You can also compare existing pending
                buyer bids.
              </p>

              {marketOffers.map((offer, index) => (
                <article
                  className="stat-card"
                  key={index}
                  style={{
                    padding: "16px",
                    marginBottom: "12px",
                  }}
                >
                  <h3>Market {index + 1}</h3>

                  <label>
                    Market name
                    <input
                      value={offer.market_name}
                      onChange={(e) => {
                        updateMarketOffer(
                          index,
                          "market_name",
                          e.target.value
                        );
                        setRecommendation(null);
                      }}
                      placeholder="Example: Davangere Market"
                    />
                  </label>

                  <label>
                    Price per kg (₹)
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={offer.price_per_kg}
                      onChange={(e) => {
                        updateMarketOffer(
                          index,
                          "price_per_kg",
                          e.target.value
                        );
                        setRecommendation(null);
                      }}
                      placeholder="Example: 30"
                    />
                  </label>

                  <label>
                    Transport cost (₹)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={offer.transport_cost}
                      onChange={(e) => {
                        updateMarketOffer(
                          index,
                          "transport_cost",
                          e.target.value
                        );
                        setRecommendation(null);
                      }}
                    />
                  </label>

                  <label>
                    Other market expenses (₹)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={offer.other_cost}
                      onChange={(e) => {
                        updateMarketOffer(
                          index,
                          "other_cost",
                          e.target.value
                        );
                        setRecommendation(null);
                      }}
                    />
                  </label>

                  {marketOffers.length > 1 && (
                    <button
                      type="button"
                      className="button button-outline"
                      onClick={() => removeMarketOffer(index)}
                    >
                      Remove market
                    </button>
                  )}
                </article>
              ))}

              <button
                type="button"
                className="button button-outline"
                onClick={addMarketOffer}
              >
                + Add another market
              </button>

              {recommendError && (
                <div
                  className="alert error"
                  style={{ marginTop: "14px" }}
                >
                  {recommendError}
                </div>
              )}

              <button
                type="submit"
                className="button button-primary"
                disabled={
                  recommendBusy ||
                  !recommendCropId ||
                  !recommendQuantity
                }
                style={{
                  display: "block",
                  width: "100%",
                  marginTop: "18px",
                }}
              >
                {recommendBusy
                  ? "Comparing markets..."
                  : "Get Best Market Recommendation"}
              </button>
            </form>
          )}

          {/* Recommendation result */}
          {recommendation && (
            <div style={{ marginTop: "24px" }}>
              <h2>🏆 Best Market Recommendation</h2>

              <article
                className="stat-card"
                style={{
                  padding: "20px",
                  border: "2px solid #16a34a",
                }}
              >
                <h3>
                  {recommendation.recommendation.market_name}
                </h3>

                <p>
                  <strong>Estimated net profit</strong>
                </p>

                <h2 style={{ color: "#15803d" }}>
                  ₹
                  {Number(
                    recommendation.recommendation.net_profit
                  ).toFixed(2)}
                </h2>

                <p>
                  Price per kg: ₹
                  {recommendation.recommendation.price_per_kg}
                </p>

                <p>
                  Revenue: ₹
                  {Number(
                    recommendation.recommendation.revenue
                  ).toFixed(2)}
                </p>

                <p>
                  Total costs: ₹
                  {Number(
                    recommendation.recommendation.total_cost
                  ).toFixed(2)}
                </p>

                <p>
                  Profit per kg: ₹
                  {Number(
                    recommendation.recommendation.profit_per_kg
                  ).toFixed(2)}
                </p>

                <p>
                  Quantity:{" "}
                  {recommendation.recommendation.quantity_kg} kg
                </p>

                <p>
                  Source: {recommendation.recommendation.source}
                </p>
              </article>

              <h3>Market comparison</h3>

              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                  }}
                >
                  <thead>
                    <tr>
                      <th align="left">Market / Buyer</th>
                      <th align="right">Price/kg</th>
                      <th align="right">Revenue</th>
                      <th align="right">Total cost</th>
                      <th align="right">Net profit</th>
                    </tr>
                  </thead>

                  <tbody>
                    {recommendation.all_options.map(
                      (option, index) => (
                        <tr key={index}>
                          <td>{option.market_name}</td>

                          <td align="right">
                            ₹
                            {Number(
                              option.price_per_kg
                            ).toFixed(2)}
                          </td>

                          <td align="right">
                            ₹
                            {Number(
                              option.revenue
                            ).toFixed(2)}
                          </td>

                          <td align="right">
                            ₹
                            {Number(
                              option.total_cost
                            ).toFixed(2)}
                          </td>

                          <td align="right">
                            <strong>
                              ₹
                              {Number(
                                option.net_profit
                              ).toFixed(2)}
                            </strong>
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>

              <p className="fine-print">
                {recommendation.message}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Farmer crop publishing form */}
      {isFarmer && (
        <section
          className="panel"
          style={{ marginBottom: "24px" }}
        >
          <div>
            <h2>🌾 Publish a new crop</h2>

            <p className="muted">
              Add your crop details to make it visible to buyers.
            </p>

            <form onSubmit={handleCreateCrop}>
              <label>
                Crop name
                <input
                  required
                  minLength="2"
                  maxLength="120"
                  value={cropForm.crop_name}
                  onChange={(e) =>
                    updateCrop("crop_name", e.target.value)
                  }
                  placeholder="Example: Tomato"
                />
              </label>

              <label>
                Category
                <select
                  value={cropForm.category}
                  onChange={(e) =>
                    updateCrop("category", e.target.value)
                  }
                >
                  <option>Vegetables</option>
                  <option>Fruits</option>
                  <option>Grains</option>
                  <option>Pulses</option>
                  <option>Spices</option>
                  <option>Other</option>
                </select>
              </label>

              <label>
                Quantity (kg)
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={cropForm.quantity_kg}
                  onChange={(e) =>
                    updateCrop("quantity_kg", e.target.value)
                  }
                  placeholder="Example: 500"
                />
              </label>

              <label>
                Expected price per kg (₹)
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={cropForm.expected_price_per_kg}
                  onChange={(e) =>
                    updateCrop(
                      "expected_price_per_kg",
                      e.target.value
                    )
                  }
                  placeholder="Example: 25"
                />
              </label>

              <label>
                Location
                <input
                  required
                  minLength="2"
                  value={cropForm.location}
                  onChange={(e) =>
                    updateCrop("location", e.target.value)
                  }
                  placeholder="Village, district"
                />
              </label>

              <label>
                Quality
                <select
                  value={cropForm.quality}
                  onChange={(e) =>
                    updateCrop("quality", e.target.value)
                  }
                >
                  <option>Grade A</option>
                  <option>Grade B</option>
                  <option>Grade C</option>
                  <option>Organic</option>
                </select>
              </label>

              <label>
                Description (optional)
                <textarea
                  maxLength="1000"
                  value={cropForm.description}
                  onChange={(e) =>
                    updateCrop("description", e.target.value)
                  }
                  placeholder="Add details about your crop..."
                  rows="3"
                />
              </label>

              {cropError && (
                <div className="alert error">{cropError}</div>
              )}

              {cropNotice && (
                <div className="alert success">{cropNotice}</div>
              )}

              <button
                className="button button-primary"
                type="submit"
                disabled={cropBusy}
              >
                {cropBusy ? "Publishing..." : "Publish crop"}
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Farmer incoming bids */}
      {isFarmer && (
        <section
          className="panel"
          style={{ marginBottom: "24px" }}
        >
          <h2>📩 Incoming Buyer Bids</h2>

          <p className="muted">
            Review offers from buyers and accept or reject
            pending bids.
          </p>

          {bidError && (
            <div className="alert error">{bidError}</div>
          )}

          {bidNotice && (
            <div className="alert success">{bidNotice}</div>
          )}

          {receivedBids.length === 0 ? (
            <p className="muted">
              No bids received yet. Buyers can place offers
              on your active crop listings.
            </p>
          ) : (
            <div
              style={{
                display: "grid",
                gap: "14px",
              }}
            >
              {receivedBids.map((bid) => (
                <article
                  className="stat-card"
                  key={bid.id}
                  style={{ padding: "18px" }}
                >
                  <h3>
                    Bid #{bid.id} · Crop #{bid.crop_id}
                  </h3>

                  <p>
                    Offer:{" "}
                    <strong>
                      ₹{bid.offered_price_per_kg}/kg
                    </strong>
                  </p>

                  <p>Quantity: {bid.quantity_kg} kg</p>
                  <p>Buyer ID: {bid.buyer_id}</p>

                  {bid.message && <p>Message: {bid.message}</p>}

                  <p>
                    Status:{" "}
                    <strong>{bid.status.toUpperCase()}</strong>
                  </p>

                  {bid.status === "pending" && (
                    <div
                      style={{
                        display: "flex",
                        gap: "10px",
                        flexWrap: "wrap",
                      }}
                    >
                      <button
                        className="button button-primary"
                        disabled={statusBusy === bid.id}
                        onClick={() =>
                          handleBidStatus(bid.id, "accepted")
                        }
                      >
                        {statusBusy === bid.id
                          ? "Please wait..."
                          : "Accept Bid"}
                      </button>

                      <button
                        className="button button-outline"
                        disabled={statusBusy === bid.id}
                        onClick={() =>
                          handleBidStatus(bid.id, "rejected")
                        }
                      >
                        Reject Bid
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          <button
            className="button button-outline"
            style={{ marginTop: "16px" }}
            onClick={loadBids}
          >
            Refresh incoming bids
          </button>
        </section>
      )}

      {/* Buyer submitted bids */}
      {!isFarmer && (
        <section
          className="panel"
          style={{ marginBottom: "24px" }}
        >
          <h2>📋 My Submitted Bids</h2>

          <p className="muted">
            Track the offers you have sent to farmers.
          </p>

          {bidError && (
            <div className="alert error">{bidError}</div>
          )}

          {bidNotice && (
            <div className="alert success">{bidNotice}</div>
          )}

          {myBids.length === 0 ? (
            <p className="muted">
              You have not placed any bids yet.
            </p>
          ) : (
            <div
              style={{
                display: "grid",
                gap: "14px",
              }}
            >
              {myBids.map((bid) => (
                <article
                  className="stat-card"
                  key={bid.id}
                  style={{ padding: "18px" }}
                >
                  <h3>
                    Bid #{bid.id} · Crop #{bid.crop_id}
                  </h3>

                  <p>
                    Your offer:{" "}
                    <strong>
                      ₹{bid.offered_price_per_kg}/kg
                    </strong>
                  </p>

                  <p>Quantity: {bid.quantity_kg} kg</p>

                  {bid.message && <p>Message: {bid.message}</p>}

                  <p>
                    Status:{" "}
                    <strong>{bid.status.toUpperCase()}</strong>
                  </p>
                </article>
              ))}
            </div>
          )}

          <button
            className="button button-outline"
            style={{ marginTop: "16px" }}
            onClick={loadBids}
          >
            Refresh my bids
          </button>
        </section>
      )}

      {/* Crop Marketplace */}
      <section className="panel">
        <div>
          <h2>🛒 Crop Marketplace</h2>

          <p className="muted">
            Browse currently active crop listings from farmers.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadCrops(search);
            }}
            style={{
              display: "flex",
              gap: "10px",
              flexWrap: "wrap",
              margin: "18px 0",
            }}
          >
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search crop name..."
              style={{
                flex: "1",
                minWidth: "180px",
              }}
            />

            <button
              className="button button-primary"
              type="submit"
            >
              Search
            </button>

            <button
              className="button button-outline"
              type="button"
              onClick={() => {
                setSearch("");
                loadCrops("");
              }}
            >
              Clear
            </button>
          </form>

          {cropError && (
            <div className="alert error">{cropError}</div>
          )}

          {crops.length === 0 ? (
            <p className="muted">
              No active crop listings found. Farmers can
              publish the first listing using the form above.
            </p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(230px, 1fr))",
                gap: "16px",
                marginTop: "18px",
              }}
            >
              {crops.map((crop) => (
                <article
                  key={crop.id}
                  className="stat-card"
                  style={{ padding: "20px" }}
                >
                  <h3>{crop.crop_name}</h3>

                  <p className="muted">{crop.category}</p>

                  <p>
                    <strong>
                      ₹{crop.expected_price_per_kg}
                    </strong>{" "}
                    / kg
                  </p>

                  <p>Quantity: {crop.quantity_kg} kg</p>
                  <p>Quality: {crop.quality}</p>
                  <p>Location: {crop.location}</p>

                  {crop.description && (
                    <p>{crop.description}</p>
                  )}

                  {isFarmer && crop.farmer_id === user.id && (
                    <button
                      className="button button-outline"
                      onClick={() => handleDeleteCrop(crop.id)}
                    >
                      Delete my listing
                    </button>
                  )}

                  {!isFarmer && (
                    <button
                      className="button button-primary"
                      style={{ marginTop: "12px" }}
                      onClick={() => openBidForm(crop)}
                    >
                      Place Bid
                    </button>
                  )}

                  {/* Buyer bid form */}
                  {!isFarmer && selectedCrop?.id === crop.id && (
                    <form
                      onSubmit={handleCreateBid}
                      style={{
                        marginTop: "18px",
                        borderTop: "1px solid #ddd",
                        paddingTop: "16px",
                      }}
                    >
                      <h3>Make an Offer</h3>

                      <label>
                        Your offer price per kg (₹)
                        <input
                          type="number"
                          required
                          min="0.01"
                          step="0.01"
                          value={bidForm.offered_price_per_kg}
                          onChange={(e) =>
                            updateBid(
                              "offered_price_per_kg",
                              e.target.value
                            )
                          }
                        />
                      </label>

                      <label>
                        Quantity required (kg)
                        <input
                          type="number"
                          required
                          min="0.01"
                          max={crop.quantity_kg}
                          step="0.01"
                          value={bidForm.quantity_kg}
                          onChange={(e) =>
                            updateBid(
                              "quantity_kg",
                              e.target.value
                            )
                          }
                          placeholder={`Maximum ${crop.quantity_kg} kg`}
                        />
                      </label>

                      <label>
                        Message to farmer
                        <textarea
                          rows="3"
                          maxLength="1000"
                          value={bidForm.message}
                          onChange={(e) =>
                            updateBid("message", e.target.value)
                          }
                          placeholder="Write your offer message..."
                        />
                      </label>

                      {bidError && (
                        <div className="alert error">
                          {bidError}
                        </div>
                      )}

                      <button
                        className="button button-primary"
                        type="submit"
                        disabled={bidBusy}
                      >
                        {bidBusy ? "Submitting..." : "Submit Bid"}
                      </button>

                      <button
                        className="button button-outline"
                        type="button"
                        style={{
                          marginLeft: "8px",
                          marginTop: "8px",
                        }}
                        onClick={() => {
                          setSelectedCrop(null);
                          setBidError("");
                        }}
                      >
                        Cancel
                      </button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          )}

          <button
            className="button button-outline"
            style={{ marginTop: "20px" }}
            onClick={() => loadCrops(search)}
          >
            Refresh listings
          </button>
        </div>
      </section>

      <footer className="footer">
        AgriConnect AI · Built for a fairer agricultural marketplace
      </footer>
    </main>
  );
}
