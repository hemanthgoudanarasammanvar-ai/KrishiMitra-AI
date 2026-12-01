# AgriConnect AI — Stage 1 Foundation

A beginner-friendly web application foundation for the AgriConnect AI hackathon project.

## Stage 1 includes
- React + Vite frontend
- FastAPI backend
- SQLite database for easy local development
- Farmer/buyer registration and login
- Password hashing and JWT authentication
- Role-based dashboard shell
- Health-check endpoint

> SQLite is used for the first local milestone so you can start without installing a database server. We can migrate to PostgreSQL when we build auctions and wallet transactions.

## Requirements
- Python 3.10+
- Node.js 20+ (LTS recommended)
- VS Code

## 1. Start the backend

Open a terminal in VS Code:

```bash
cd backend
python -m venv .venv
```

Activate the environment:

Windows PowerShell:
```powershell
.venv\Scripts\Activate.ps1
```

Windows CMD:
```cmd
.venv\Scripts\activate.bat
```

macOS/Linux:
```bash
source .venv/bin/activate
```

Install dependencies and run:

```bash
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Backend:
- API: http://127.0.0.1:8000
- Interactive API docs: http://127.0.0.1:8000/docs
- Health check: http://127.0.0.1:8000/health

## 2. Start the frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the URL printed by Vite, normally http://localhost:5173.

## 3. Try the app
1. Choose Farmer or Buyer.
2. Register with a name, email and password.
3. You will be signed in and see the dashboard.
4. Log out and sign in again to test login.

For local testing, use a password with at least 8 characters.

## API endpoints
- `GET /health`
- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me` (requires Bearer token)

## Project structure

```text
agriconnect-ai/
├── backend/
│   ├── app/
│   │   ├── routers/
│   │   │   └── auth.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── main.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   └── security.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── api.js
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── index.html
│   └── package.json
└── README.md
```

## Important
- This is a development foundation, not a production deployment.
- Do not commit real passwords, API keys, `.env` files, database files or private farmer information.
- Before public deployment, configure a strong `SECRET_KEY`, HTTPS, rate limiting, email/OTP verification, secure cookie/token storage, backups and production database migrations.
