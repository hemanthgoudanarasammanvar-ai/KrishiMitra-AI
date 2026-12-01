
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

function SectionTitle({ eyebrow, title, description }) {
  return (
    <div className="section-heading">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2>{title}</h2>
      {description && <p className="muted">{description}</p>}
    </div>
  );
}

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

  const [myBids, setMyBids] = useState([]);
  const [receivedBids, setReceivedBids] = useState([]);
  const [selectedCrop, setSelectedCrop] = useState(null);
  const [bidForm, setBidForm] = useState(emptyBidForm);
  const [bidBusy, setBidBusy] = useState(false);
  const [bidError, setBidError] = useState("");
  const [bidNotice, setBidNotice] = useState("");
  const [statusBusy, setStatusBusy] = useState(null);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationError, setNotificationError] = useState("");

  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantError, setAssistantError] = useState("");
  const [assistantLanguage, setAssistantLanguage] = useState("English");
  const [assistantMode, setAssistantMode] = useState("text");
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef(null);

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

  const isFarmer = user?.role === "farmer";

  const myCrops = crops.filter(
    (crop) => crop.farmer_id === user?.id
  );

  const pendingReceivedBids = receivedBids.filter(
    (bid) => bid.status === "pending"
  );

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

  async function handleMarkNotificationRead(notificationId) {
    try {
      await api.markNotificationRead(notificationId, token);
      await loadNotifications();
    } catch (err) {
      setNotificationError(err.message);
    }
  }

  function speakAnswer(text) {
    if (!("speechSynthesis" in window)) {
      setAssistantError("Voice output is not supported in this browser.");
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const voiceLanguages = {
      English: "en-IN",
      Kannada: "kn-IN",
      Hindi: "hi-IN",
    };

    utterance.lang = voiceLanguages[assistantLanguage] || "en-IN";
    utterance.rate = 0.95;
    utterance.pitch = 1;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  }

  async function handleAskAssistant(event, suppliedQuestion = null) {
    if (event) event.preventDefault();

    const question = (suppliedQuestion ?? assistantQuestion).trim();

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
          message.role === "user" || message.role === "assistant"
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

      const answer = result.answer || "No answer was returned.";

      setAssistantMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: answer,
          source: result.source,
        },
      ]);

      if (assistantMode === "voice") speakAnswer(answer);
    } catch (err) {
      setAssistantError(err.message);

      setAssistantMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: "Sorry, I could not process your question. Please try again.",
        },
      ]);
    } finally {
      setAssistantBusy(false);
    }
  }

  function stopSpeaking() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }

  function startVoiceAssistant() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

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

    recognition.lang = voiceLanguages[assistantLanguage] || "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setAssistantQuestion(transcript);
      handleAskAssistant(null, transcript);
    };

    recognition.onerror = (event) => {
      setIsListening(false);

      if (event.error !== "no-speech" && event.error !== "aborted") {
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
    } catch {
      setIsListening(false);
      setAssistantError("Could not start the microphone. Please try again.");
    }
  }

  useEffect(() => {
    return () => {
      if (recognitionRef.current) recognitionRef.current.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    if (!token) return;

    api.me(token).then(setUser).catch(() => {
      localStorage.removeItem("agri_token");
      setToken(null);
      setUser(null);
    });
  }, [token]);

  async function loadCrops(searchTerm = "") {
    try {
      setCropError("");
      const result = await api.listCrops(searchTerm);
      setCrops(result);
    } catch (err) {
      setCropError(err.message);
    }
  }

  async function loadBids() {
    if (!token || !user) return;

    try {
      if (user.role === "buyer") {
        setMyBids(await api.getMyBids(token));
      } else if (user.role === "farmer") {
        setReceivedBids(await api.getReceivedBids(token));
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

  useEffect(() => {
    if (!user || !token) return;

    const notificationTimer = window.setInterval(
      loadNotifications,
      5000
    );

    return () => window.clearInterval(notificationTimer);
  }, [user, token]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateCrop(field, value) {
    setCropForm((current) => ({ ...current, [field]: value }));
  }

  function updateBid(field, value) {
    setBidForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const payload =
        mode === "register"
          ? form
          : { email: form.email, password: form.password };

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

  async function handleCreateCrop(event) {
    event.preventDefault();
    setCropBusy(true);
    setCropError("");
    setCropNotice("");

    try {
      const payload = {
        ...cropForm,
        quantity_kg: Number(cropForm.quantity_kg),
        expected_price_per_kg: Number(cropForm.expected_price_per_kg),
      };

      await api.createCrop(payload, token);
      setCropForm(emptyCropForm);
      setCropNotice("Your crop listing was published successfully.");
      await loadCrops(search);
    } catch (err) {
      setCropError(err.message);
    } finally {
      setCropBusy(false);
    }
  }

  async function handleDeleteCrop(cropId) {
    if (!window.confirm("Are you sure you want to delete this listing?")) {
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

  function openBidForm(crop) {
    setSelectedCrop(crop);
    setBidForm({
      offered_price_per_kg: String(crop.expected_price_per_kg),
      quantity_kg: "",
      message: "",
    });
    setBidError("");
    setBidNotice("");
  }

  async function handleCreateBid(event) {
    event.preventDefault();
    if (!selectedCrop) return;

    setBidBusy(true);
    setBidError("");
    setBidNotice("");

    try {
      const payload = {
        crop_id: selectedCrop.id,
        offered_price_per_kg: Number(bidForm.offered_price_per_kg),
        quantity_kg: Number(bidForm.quantity_kg),
        message: bidForm.message,
      };

      await api.createBid(payload, token);
      setBidNotice("Your bid has been submitted successfully!");
      setSelectedCrop(null);
      setBidForm(emptyBidForm);
      await loadBids();
    } catch (err) {
      setBidError(err.message);
    } finally {
      setBidBusy(false);
    }
  }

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

      await Promise.all([loadBids(), loadCrops(search)]);
    } catch (err) {
      setBidError(err.message);
    } finally {
      setStatusBusy(null);
    }
  }

  function updateMarketOffer(index, field, value) {
    setMarketOffers((previous) =>
      previous.map((offer, i) =>
        i === index ? { ...offer, [field]: value } : offer
      )
    );
  }

  function addMarketOffer() {
    setMarketOffers((previous) => [
      ...previous,
      { ...emptyMarketOffer },
    ]);
  }

  function removeMarketOffer(index) {
    setMarketOffers((previous) =>
      previous.filter((_, i) => i !== index)
    );
  }

  async function handleRecommendMarket(event) {
    event.preventDefault();
    setRecommendBusy(true);
    setRecommendError("");
    setRecommendation(null);

    try {
      const quantity = Number(recommendQuantity);

      if (!recommendCropId) throw new Error("Please select a crop.");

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

      setRecommendation(await api.recommendMarket(payload, token));
    } catch (err) {
      setRecommendError(err.message);
    } finally {
      setRecommendBusy(false);
    }
  }

  function logout() {
    stopSpeaking();
    if (recognitionRef.current) recognitionRef.current.stop();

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

    setRecommendCropId("");
    setRecommendQuantity("");
    setLabourCost("0");
    setPackagingCost("0");
    setAdditionalCost("0");
    setMarketOffers([{ ...emptyMarketOffer }]);
    setRecommendation(null);
    setRecommendError("");
  }

  // AUTHENTICATION SCREEN
  if (!user) {
    return (
      <main className="auth-layout">
        <section className="hero-panel">
          <div className="hero-content">
            <a className="brand brand-light" href="#">
              <span className="brand-mark">✳</span>
              <span>AgriConnect <b>AI</b></span>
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
                market opportunities and make informed selling decisions.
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
            <p className="eyebrow">WELCOME TO AGRICONNECT AI</p>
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
                    onChange={(e) => update("full_name", e.target.value)}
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
                  onChange={(e) => update("email", e.target.value)}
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
                  onChange={(e) => update("password", e.target.value)}
                  placeholder="At least 8 characters"
                />
              </label>

              {mode === "register" && (
                <>
                  <label>
                    I am joining as
                    <select
                      value={form.role}
                      onChange={(e) => update("role", e.target.value)}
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

              {error && <div className="alert error">{error}</div>}
              {notice && <div className="alert success">{notice}</div>}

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
              By continuing, you agree to use the platform responsibly.
              This is a hackathon development prototype.
            </p>
          </div>
        </section>
      </main>
    );
  }

  // SIGNED-IN DASHBOARD
  return (
    <main className="app-shell agri-layout">
      <aside className="agri-sidebar">
        <a className="agri-logo" href="#dashboard">
          <span className="agri-logo-icon">🌿</span>
          <span>AgriConnect <b>AI</b></span>
        </a>

        <p className="agri-nav-label">WORKSPACE</p>

        <nav className="agri-navigation">
          <a href="#dashboard" className="agri-nav-link">
            <span>▦</span> Dashboard
          </a>
          <a href="#assistant" className="agri-nav-link">
            <span>✦</span> AI Assistant
          </a>

          {isFarmer && (
            <>
              <a href="#recommendations" className="agri-nav-link">
                <span>↗</span> Market Insights
              </a>
              <a href="#publish" className="agri-nav-link">
                <span>＋</span> Publish Crop
              </a>
              <a href="#incoming-bids" className="agri-nav-link">
                <span>⇄</span> Incoming Bids
              </a>
            </>
          )}

          {!isFarmer && (
            <a href="#my-bids" className="agri-nav-link">
              <span>▤</span> My Bids
            </a>
          )}

          <a href="#marketplace" className="agri-nav-link">
            <span>⌕</span> Marketplace
          </a>
        </nav>

        <div className="agri-sidebar-bottom">
          <div className="agri-sidebar-status">
            <span className="agri-online-dot"></span>
            Platform Online
          </div>
          <p>Growing smarter together.</p>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="topbar">
          <div className="topbar-heading">
            <p className="eyebrow">AGRICONNECT AI WORKSPACE</p>
            <h2>Dashboard</h2>
          </div>

          <div className="topbar-actions">
            <span className="user-chip">
              <span className="user-avatar">
                {user.full_name?.charAt(0)?.toUpperCase() || "U"}
              </span>
              <span>
                <strong>{user.full_name}</strong>
                <small>{isFarmer ? "Farmer" : "Buyer"}</small>
              </span>
            </span>

            <div className="notification-wrapper">
              <button
                className="button button-outline notification-button"
                type="button"
                onClick={() => {
                  setShowNotifications((current) => !current);
                  loadNotifications();
                }}
                aria-label="Open notifications"
              >
                🔔
                <span>Notifications</span>
                {unreadCount > 0 && (
                  <span className="notification-count">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <section className="notification-dropdown">
                  <div className="notification-heading">
                    <h3>Notifications</h3>
                    <button
                      type="button"
                      className="button button-outline"
                      onClick={() => setShowNotifications(false)}
                    >
                      Close
                    </button>
                  </div>

                  {notificationError && (
                    <div className="alert error">{notificationError}</div>
                  )}

                  {notifications.length === 0 ? (
                    <p className="muted">
                      No notifications yet. New bid activity will appear here.
                    </p>
                  ) : (
                    <div className="notification-list">
                      {notifications.map((notification) => (
                        <article
                          key={notification.id}
                          className={`notification-item ${
                            notification.is_read ? "" : "unread"
                          }`}
                        >
                          <div className="notification-item-heading">
                            <strong>{notification.title}</strong>
                            {!notification.is_read && (
                              <span className="new-label">NEW</span>
                            )}
                          </div>

                          <p>{notification.message}</p>
                          <small>
                            {new Date(
                              notification.created_at
                            ).toLocaleString()}
                          </small>

                          {!notification.is_read && (
                            <button
                              type="button"
                              className="button button-outline"
                              onClick={() =>
                                handleMarkNotificationRead(notification.id)
                              }
                            >
                              Mark as read
                            </button>
                          )}
                        </article>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="button button-outline refresh-notifications"
                    onClick={loadNotifications}
                  >
                    Refresh notifications
                  </button>
                </section>
              )}
            </div>

            <button className="button button-outline signout-button" onClick={logout}>
              Sign out
            </button>
          </div>
        </header>

        <section className="welcome" id="dashboard">
          <div>
            <p className="eyebrow">YOUR AGRICULTURAL MARKETPLACE</p>
            <h1>Welcome, {user.full_name.split(" ")[0]}.</h1>
            <p>
              Your {user.role} workspace is ready. Explore the live crop
              marketplace.
            </p>
          </div>
          <span className="role-pill">
            {isFarmer ? "🌱 Farmer account" : "🛒 Buyer account"}
          </span>
        </section>

        <section className="stat-grid">
          {(isFarmer
            ? [
                [String(myCrops.length), "Your active crop listings", "🌾"],
                [
                  String(pendingReceivedBids.length),
                  "Incoming pending bids",
                  "📩",
                ],
                [
                  String(
                    receivedBids.filter((bid) => bid.status === "accepted")
                      .length
                  ),
                  "Accepted bids",
                  "✓",
                ],
              ]
            : [
                [String(crops.length), "Available listings", "🌱"],
                [String(myBids.length), "Bids placed", "📋"],
                [
                  String(
                    myBids.filter((bid) => bid.status === "accepted").length
                  ),
                  "Accepted bids",
                  "✓",
                ],
              ]
          ).map(([value, label, icon]) => (
            <article className="stat-card" key={label}>
              <div className="stat-icon">{icon}</div>
              <strong>{value}</strong>
              <span>{label}</span>
            </article>
          ))}
        </section>

        {/* AI ASSISTANT */}
        <section className="panel" id="assistant">
          <SectionTitle
            eyebrow="YOUR FARMING COMPANION"
            title="🤖 AgriConnect AI Assistant"
            description="Ask questions about available crops, prices, quantities and marketplace opportunities."
          />

          <div className="assistant-mode-switch">
            <button
              type="button"
              className={assistantMode === "text" ? "active" : ""}
              onClick={() => {
                stopSpeaking();
                setAssistantMode("text");
                setAssistantError("");
              }}
            >
              ⌨️ Text mode
            </button>
            <button
              type="button"
              className={assistantMode === "voice" ? "active" : ""}
              onClick={() => {
                setAssistantMode("voice");
                setAssistantError("");
              }}
            >
              🎤 Voice mode
            </button>
          </div>

          <label>
            Assistant language
            <select
              value={assistantLanguage}
              onChange={(e) => setAssistantLanguage(e.target.value)}
            >
              <option value="English">English</option>
              <option value="Kannada">ಕನ್ನಡ (Kannada)</option>
              <option value="Hindi">हिन्दी (Hindi)</option>
            </select>
          </label>

          <div className="assistant-chat">
            {assistantMessages.length === 0 && (
              <div className="assistant-welcome">
                <span className="assistant-welcome-icon">✦</span>
                <h3>How can I help you today?</h3>
                <p>Ask me about your crops, market prices or farming decisions.</p>
                <div className="suggestion-list">
                  <span>Show me available crops</span>
                  <span>What is the price of Capsicum?</span>
                  <span>Show me the highest bid</span>
                  <span>Give me farming advice</span>
                </div>
              </div>
            )}

            {assistantMessages.map((message, index) => (
              <div
                key={index}
                className={`chat-message ${
                  message.role === "user" ? "user-message" : "ai-message"
                }`}
              >
                <strong>
                  {message.role === "user" ? "You" : "AgriConnect AI"}
                </strong>
                <p>{message.text}</p>
                {message.source && (
                  <small>Source: {message.source}</small>
                )}
              </div>
            ))}

            {assistantBusy && (
              <p className="assistant-thinking">
                AgriConnect AI is thinking...
              </p>
            )}
          </div>

          {assistantError && (
            <div className="alert error">{assistantError}</div>
          )}

          {assistantMode === "text" ? (
            <form className="assistant-input-row" onSubmit={handleAskAssistant}>
              <input
                type="text"
                value={assistantQuestion}
                onChange={(e) => setAssistantQuestion(e.target.value)}
                placeholder="Ask AgriConnect AI a question..."
                maxLength="1000"
                required
              />
              <button
                type="submit"
                className="button button-primary"
                disabled={assistantBusy || !assistantQuestion.trim()}
              >
                {assistantBusy ? "Thinking..." : "Send →"}
              </button>
            </form>
          ) : (
            <div className="voice-controls">
              <button
                type="button"
                className="button button-primary"
                onClick={startVoiceAssistant}
                disabled={assistantBusy}
              >
                {isListening ? "🎙️ Listening..." : "🎤 Start Speaking"}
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
              ? "Speak your question. The assistant responds with text and voice."
              : "Type your question and receive an AI-powered response."}
          </p>
        </section>

        {/* MARKET RECOMMENDATIONS */}
        {isFarmer && (
          <section className="panel" id="recommendations">
            <SectionTitle
              eyebrow="SELL SMARTER"
              title="📊 Profit & Market Recommendations"
              description="Compare market offers and existing buyer bids to identify the option with the highest estimated net profit."
            />

            {myCrops.length === 0 ? (
              <div className="alert error">
                Publish an active crop listing before using the profit and
                market recommendation tool.
              </div>
            ) : (
              <form onSubmit={handleRecommendMarket}>
                <div className="form-grid">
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
                </div>

                <h3 className="subsection-title">Estimated expenses (₹)</h3>

                <div className="form-grid three-columns">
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
                </div>

                <div className="subsection-heading">
                  <div>
                    <h3 className="subsection-title">Market offers</h3>
                    <p className="muted">
                      Enter prices and expenses offered by different markets.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={addMarketOffer}
                  >
                    + Add market
                  </button>
                </div>

                <div className="market-offer-grid">
                  {marketOffers.map((offer, index) => (
                    <article className="offer-card" key={index}>
                      <div className="offer-card-heading">
                        <h3>Market {index + 1}</h3>
                        {marketOffers.length > 1 && (
                          <button
                            type="button"
                            className="text-button danger-text"
                            onClick={() => removeMarketOffer(index)}
                          >
                            Remove
                          </button>
                        )}
                      </div>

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
                      <div className="form-grid">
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
                      </div>
                    </article>
                  ))}
                </div>

                {recommendError && (
                  <div className="alert error">{recommendError}</div>
                )}

                <button
                  type="submit"
                  className="button button-primary full-button"
                  disabled={
                    recommendBusy ||
                    !recommendCropId ||
                    !recommendQuantity
                  }
                >
                  {recommendBusy
                    ? "Comparing markets..."
                    : "Get Best Market Recommendation →"}
                </button>
              </form>
            )}

            {recommendation && (
              <div className="recommendation-result">
                <h2>🏆 Best Market Recommendation</h2>
                <article className="best-market-card">
                  <p className="eyebrow">RECOMMENDED MARKET</p>
                  <h3>{recommendation.recommendation.market_name}</h3>
                  <span className="profit-label">Estimated net profit</span>
                  <strong className="profit-value">
                    ₹
                    {Number(
                      recommendation.recommendation.net_profit
                    ).toFixed(2)}
                  </strong>
                  <div className="profit-details">
                    <span>
                      Price/kg: ₹{recommendation.recommendation.price_per_kg}
                    </span>
                    <span>
                      Revenue: ₹
                      {Number(
                        recommendation.recommendation.revenue
                      ).toFixed(2)}
                    </span>
                    <span>
                      Total costs: ₹
                      {Number(
                        recommendation.recommendation.total_cost
                      ).toFixed(2)}
                    </span>
                    <span>
                      Profit/kg: ₹
                      {Number(
                        recommendation.recommendation.profit_per_kg
                      ).toFixed(2)}
                    </span>
                    <span>
                      Quantity: {recommendation.recommendation.quantity_kg} kg
                    </span>
                    <span>
                      Source: {recommendation.recommendation.source}
                    </span>
                  </div>
                </article>

                <h3 className="subsection-title">Market comparison</h3>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Market / Buyer</th>
                        <th>Price/kg</th>
                        <th>Revenue</th>
                        <th>Total cost</th>
                        <th>Net profit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recommendation.all_options.map((option, index) => (
                        <tr key={index}>
                          <td>{option.market_name}</td>
                          <td>₹{Number(option.price_per_kg).toFixed(2)}</td>
                          <td>₹{Number(option.revenue).toFixed(2)}</td>
                          <td>₹{Number(option.total_cost).toFixed(2)}</td>
                          <td>
                            <strong>
                              ₹{Number(option.net_profit).toFixed(2)}
                            </strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="fine-print">{recommendation.message}</p>
              </div>
            )}
          </section>
        )}

        {/* PUBLISH CROP */}
        {isFarmer && (
          <section className="panel" id="publish">
            <SectionTitle
              eyebrow="GROW YOUR BUSINESS"
              title="🌾 Publish a new crop"
              description="Add your crop details to make it visible to buyers."
            />

            <form onSubmit={handleCreateCrop}>
              <div className="form-grid">
                <label>
                  Crop name
                  <input
                    required
                    minLength="2"
                    maxLength="120"
                    value={cropForm.crop_name}
                    onChange={(e) => updateCrop("crop_name", e.target.value)}
                    placeholder="Example: Tomato"
                  />
                </label>
                <label>
                  Category
                  <select
                    value={cropForm.category}
                    onChange={(e) => updateCrop("category", e.target.value)}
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
                      updateCrop("expected_price_per_kg", e.target.value)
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
                    onChange={(e) => updateCrop("location", e.target.value)}
                    placeholder="Village, district"
                  />
                </label>
                <label>
                  Quality
                  <select
                    value={cropForm.quality}
                    onChange={(e) => updateCrop("quality", e.target.value)}
                  >
                    <option>Grade A</option>
                    <option>Grade B</option>
                    <option>Grade C</option>
                    <option>Organic</option>
                  </select>
                </label>
              </div>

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

              {cropError && <div className="alert error">{cropError}</div>}
              {cropNotice && <div className="alert success">{cropNotice}</div>}

              <button
                className="button button-primary"
                type="submit"
                disabled={cropBusy}
              >
                {cropBusy ? "Publishing..." : "Publish crop →"}
              </button>
            </form>
          </section>
        )}

        {/* INCOMING BIDS */}
        {isFarmer && (
          <section className="panel" id="incoming-bids">
            <SectionTitle
              eyebrow="BUYER OFFERS"
              title="📩 Incoming Buyer Bids"
              description="Review offers from buyers and accept or reject pending bids."
            />

            {bidError && <div className="alert error">{bidError}</div>}
            {bidNotice && <div className="alert success">{bidNotice}</div>}

            {receivedBids.length === 0 ? (
              <p className="empty-state">
                No bids received yet. Buyers can place offers on your active
                crop listings.
              </p>
            ) : (
              <div className="record-grid">
                {receivedBids.map((bid) => (
                  <article className="record-card" key={bid.id}>
                    <div className="record-card-heading">
                      <h3>Bid #{bid.id}</h3>
                      <span className={`status-pill ${bid.status}`}>
                        {bid.status}
                      </span>
                    </div>
                    <p>Crop ID: {bid.crop_id}</p>
                    <p>
                      Offer: <strong>₹{bid.offered_price_per_kg}/kg</strong>
                    </p>
                    <p>Quantity: {bid.quantity_kg} kg</p>
                    <p>Buyer ID: {bid.buyer_id}</p>
                    {bid.message && <p>Message: {bid.message}</p>}

                    {bid.status === "pending" && (
                      <div className="record-actions">
                        <button
                          className="button button-primary"
                          disabled={statusBusy === bid.id}
                          onClick={() => handleBidStatus(bid.id, "accepted")}
                        >
                          {statusBusy === bid.id ? "Please wait..." : "Accept"}
                        </button>
                        <button
                          className="button button-outline"
                          disabled={statusBusy === bid.id}
                          onClick={() => handleBidStatus(bid.id, "rejected")}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}

            <button
              className="button button-outline"
              onClick={loadBids}
              style={{ marginTop: "16px" }}
            >
              Refresh incoming bids
            </button>
          </section>
        )}

        {/* BUYER BIDS */}
        {!isFarmer && (
          <section className="panel" id="my-bids">
            <SectionTitle
              eyebrow="YOUR OFFERS"
              title="📋 My Submitted Bids"
              description="Track the offers you have sent to farmers."
            />

            {bidError && <div className="alert error">{bidError}</div>}
            {bidNotice && <div className="alert success">{bidNotice}</div>}

            {myBids.length === 0 ? (
              <p className="empty-state">You have not placed any bids yet.</p>
            ) : (
              <div className="record-grid">
                {myBids.map((bid) => (
                  <article className="record-card" key={bid.id}>
                    <div className="record-card-heading">
                      <h3>Bid #{bid.id}</h3>
                      <span className={`status-pill ${bid.status}`}>
                        {bid.status}
                      </span>
                    </div>
                    <p>Crop ID: {bid.crop_id}</p>
                    <p>
                      Your offer:{" "}
                      <strong>₹{bid.offered_price_per_kg}/kg</strong>
                    </p>
                    <p>Quantity: {bid.quantity_kg} kg</p>
                    {bid.message && <p>Message: {bid.message}</p>}
                  </article>
                ))}
              </div>
            )}

            <button
              className="button button-outline"
              onClick={loadBids}
              style={{ marginTop: "16px" }}
            >
              Refresh my bids
            </button>
          </section>
        )}

        {/* MARKETPLACE */}
        <section className="panel" id="marketplace">
          <SectionTitle
            eyebrow="EXPLORE THE MARKET"
            title="🛒 Crop Marketplace"
            description="Browse currently active crop listings from farmers."
          />

          <form
            className="market-search"
            onSubmit={(e) => {
              e.preventDefault();
              loadCrops(search);
            }}
          >
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search crop name..."
            />
            <button className="button button-primary" type="submit">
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

          {cropError && <div className="alert error">{cropError}</div>}

          {crops.length === 0 ? (
            <p className="empty-state">
              No active crop listings found. Farmers can publish the first
              listing using the form above.
            </p>
          ) : (
            <div className="crop-grid">
              {crops.map((crop) => (
                <article className="crop-card" key={crop.id}>
                  <div className="crop-card-top">
                    <span className="crop-symbol">🌱</span>
                    <span className="category-pill">{crop.category}</span>
                  </div>

                  <h3>{crop.crop_name}</h3>
                  <div className="crop-price">
                    ₹{crop.expected_price_per_kg}
                    <small> / kg</small>
                  </div>

                  <div className="crop-details">
                    <span>📦 {crop.quantity_kg} kg available</span>
                    <span>⭐ {crop.quality}</span>
                    <span>📍 {crop.location}</span>
                  </div>

                  {crop.description && (
                    <p className="crop-description">{crop.description}</p>
                  )}

                  {isFarmer && crop.farmer_id === user.id && (
                    <button
                      className="button button-outline crop-action"
                      onClick={() => handleDeleteCrop(crop.id)}
                    >
                      Delete my listing
                    </button>
                  )}

                  {!isFarmer && (
                    <button
                      className="button button-primary crop-action"
                      onClick={() => openBidForm(crop)}
                    >
                      Place Bid →
                    </button>
                  )}

                  {!isFarmer && selectedCrop?.id === crop.id && (
                    <form className="bid-form" onSubmit={handleCreateBid}>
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
                            updateBid("offered_price_per_kg", e.target.value)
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
                            updateBid("quantity_kg", e.target.value)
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

                      {bidError && <div className="alert error">{bidError}</div>}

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
        </section>

        <footer className="footer">
          <span>🌿</span> AgriConnect AI · Built for a fairer agricultural
          marketplace
        </footer>
      </div>
    </main>
  );
}
