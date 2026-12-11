# CampusConnect

**Tagline:** *Every Student Has a Voice.*

CampusConnect is a full-stack student-to-administrator communication, contribution, and campus governance web application built with **React**, **TypeScript**, **Tailwind CSS**, and **Firebase** (Authentication, Cloud Firestore, and Cloud Storage). Students connect directly with campus administration without needing to compose external emails, while verified administrators manage submissions, announcements, student accounts, and audit trails under strict Firestore Security Rules.

---

## Core Capabilities

- **Dual Firebase Authentication**: Google Sign-In (`signInWithPopup`) and Phone Number OTP (`RecaptchaVerifier` + `signInWithPhoneNumber`). Passwords and OTP codes are never stored in Firestore.
- **Student Portal**:
  - Personalized dashboard with live submission counters and unread notification alerts.
  - Structured submission form across 9 categories (Idea, Suggestion, Complaint, Question, Campus Information, Event Proposal, Technical Problem, General Feedback, Other).
  - Optional validated image (JPEG/PNG/WebP/GIF, max 5 MB) and document (PDF/DOC/DOCX/TXT, max 10 MB) attachments via Firebase Storage.
  - Choice of **Private to Admin** or **Public to Students** (visible on the Campus Board only after admin approval).
  - Immutable student submissions after posting, with direct in-app reply threads to administration.
  - Real-time notifications, published announcements, and private student profile management.
- **Verified Administrator Console**:
  - Accessible exclusively to verified administrators (authorized via `/admins/{uid}` in Firestore or the verified bootstrapped owner account).
  - Search and filter submissions by category, status, date range, and visibility.
  - Approve, reject, mark under review, resolve, archive, edit, reply to, or permanently delete submissions (with confirmation dialogs).
  - Publish, edit, pin, unpublish, and delete campus announcements.
  - Manage student accounts (suspend/reactivate — enforced immediately in Firestore Security Rules).
  - Export filtered submission records to RFC-4180 formula-safe CSV.
  - Append-only administrator `activityLogs` audit history and verified Admin UID registry.
- **Responsive Dual-Theme Interface**: Light and dark mode with accessible focus states, tabular numerals, loading skeletons, empty states, Privacy Notice, and Terms of Use.

---

## Project Structure

```text
├── firebase-blueprint.json   # Firestore entity schemas and collection map
├── firestore.rules           # Hardened Zero-Trust Firestore Security Rules
├── firestore.indexes.json    # Composite Firestore index definitions
├── firestore.rules.test.ts   # Dirty Dozen security rule verification cases
├── security_spec.md          # Data invariants and adversarial threat spec
├── storage.rules             # Firebase Storage MIME/size/ownership rules
├── .env.example              # Environment variable placeholders
└── src/
    ├── App.tsx               # Root router & role-gated workspace shell
    ├── lib/firebase.ts       # Firebase initialization, connection check & error handler
    ├── types/campus.ts       # Shared TypeScript models & schema validation constants
    ├── services/
    │   └── campusService.ts  # Firestore & Storage operations, audit logging, CSV export
    ├── contexts/
    │   ├── AuthContext.tsx   # Firebase Auth gate, admin verification, live profile sync
    │   └── ThemeContext.tsx  # Light/dark theme state
    └── components/
        ├── AuthScreen.tsx
        ├── AppShell.tsx
        ├── StudentDashboard.tsx
        ├── AdminDashboard.tsx
        ├── SubmissionForm.tsx
        ├── SubmissionDetailModal.tsx
        ├── StatusText.tsx
        ├── ConfirmDialog.tsx
        ├── LegalModal.tsx
        ├── FirebaseSetupScreen.tsx
        └── ErrorBoundary.tsx
```

---

## Firebase Setup Instructions

### 1. Create or Select a Firebase Project
1. Open the [Firebase Console](https://console.firebase.google.com/) and create a project (or use the auto-provisioned project in AI Studio).
2. Add a **Web App** in **Project Settings -> General -> Your apps** and copy the SDK config values.

### 2. Enable Authentication Providers
1. Go to **Authentication -> Sign-in method**.
2. Enable **Google** sign-in.
3. Enable **Phone** sign-in (for OTP login).
   - *Tip for development:* Under **Phone -> Phone numbers for testing**, you can register test phone numbers and 6-digit verification codes without requiring SMS billing.
4. Under **Authentication -> Settings -> Authorized domains**, add `localhost` and your production domain (e.g., `your-app.vercel.app`).

### 3. Enable Firestore & Storage and Deploy Rules
1. Create a **Cloud Firestore** database.
2. Enable **Cloud Storage** if you want students to upload image and document attachments.
3. Deploy the included security rules and indexes using the Firebase CLI:

```bash
npm install -g firebase-tools
firebase login
firebase use <YOUR_FIREBASE_PROJECT_ID>
firebase deploy --only firestore:rules,firestore:indexes,storage
```

### 4. Assign Your Verified Administrator Firebase UID
CampusConnect **never** allows public sign-ups to self-assign admin privileges and does **not** automatically make the first registrant an admin.

To designate a verified Firebase UID as an administrator:
1. Sign in once using Google or Phone OTP, then open **Student Profile** to copy your **Verified Firebase UID** (or copy it from **Firebase Console -> Authentication -> Users**).
2. In **Firebase Console -> Firestore Database**, create a document in the `admins` collection:
   - **Collection ID:** `admins`
   - **Document ID:** `<YOUR_VERIFIED_FIREBASE_UID>`
   - **Fields:**
     - `uid` (string): `<YOUR_VERIFIED_FIREBASE_UID>`
     - `label` (string): `"Primary Administrator"`
     - `email` (string, optional): `"admin@yourdomain.edu"`
     - `grantedBy` (string): `"console_bootstrap"`
     - `createdAt` (timestamp): current server timestamp
3. Reload CampusConnect. You will immediately have verified access to the **Admin Console** and can add or revoke additional admin UIDs directly from **Admin Security**.

---

## Local Development Instructions

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Firebase Web App credentials:
   ```bash
   cp .env.example .env
   ```
3. Start the development server on port 3000:
   ```bash
   npm run dev
   ```
4. Type-check and build for production:
   ```bash
   npm run lint
   npm run build
   ```
5. Lint Firestore Security Rules:
   ```bash
   npx eslint firestore.rules
   ```

---

## GitHub Push Instructions

```bash
git init
git add .
git commit -m "Initial CampusConnect full-stack Firebase application"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/campusconnect.git
git push -u origin main
```

> Make sure `.env` is listed in `.gitignore` and never commit private keys or service account files.

---

## Vercel Deployment Instructions

1. Import your GitHub repository in the [Vercel Dashboard](https://vercel.com/new).
2. Keep the default Vite settings:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add all `VITE_FIREBASE_*` environment variables from `.env.example` under **Project Settings -> Environment Variables**.
4. Deploy the project.
5. Copy your live Vercel domain (e.g. `campusconnect.vercel.app`) and add it to **Firebase Console -> Authentication -> Settings -> Authorized domains** so Google Sign-In and Phone OTP reCAPTCHA succeed in production.

---

## Security Note

While `firestore.rules` and `storage.rules` are designed with default-deny rules, strict key allowlists, server-timestamp verification, and PII isolation, always review and audit your security rules in the Firebase Rules Simulator before launching broadly to a live campus.
