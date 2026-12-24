# S7 Dairy: Spring Boot + MySQL + React (JS)

## 1. Generate the project (once, Node 20.11+)
    npm install
    node migrate.mjs /path/to/your/cloned/repo
Output: `s7-dairy/backend` and `s7-dairy/frontend`. Commit them; the old repo and this kit are then not needed.

## 2. Google sign-in
Google Cloud Console > Credentials > OAuth client (Web).
Redirect URI: `http://localhost:8081/login/oauth2/code/google`

## 3. Backend (Docker)
    cd s7-dairy/backend
    cp .env.example .env   # DB_*, JWT_SECRET, GOOGLE_CLIENT_ID/SECRET, ADMIN_EMAILS
    docker compose up --build

## 4. Frontend
    cd s7-dairy/frontend
    cp .env.example .env
    npm install && npm run dev      # http://localhost:5173
Deploy: `docker build --build-arg VITE_API_URL=https://api.example.com -t s7-web . && docker run -p 80:80 s7-web`
On the backend set FRONTEND_URL to the frontend's address.

## Roles
ADMIN: a Google sign-in listed in ADMIN_EMAILS. CUSTOMER: everyone who registers.
DELIVERY: Admin > Customers > View > "Make delivery partner"; they get a Deliveries menu item.
