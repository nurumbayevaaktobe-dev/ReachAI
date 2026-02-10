# OutreachAI - AI Sales Agent for B2B SaaS

**A production-ready AI-powered B2B sales outreach automation system** that autonomously finds leads, personalizes emails using AI, manages multi-step campaigns, and tracks engagement.

## 🚀 Features

- **🎯 Smart Lead Finding**: Automatically discovers B2B leads matching your Ideal Customer Profile (ICP)
- **✨ AI Email Personalization**: Generates highly personalized cold emails using Groq API (Llama 3.1 70B)
- **📧 Email Campaign Management**: Multi-step email sequences with automated follow-ups
- **🔄 Account Rotation**: Supports multiple Gmail accounts with automatic rotation to bypass daily limits
- **📊 Real-time Analytics**: Track opens, clicks, replies, and conversion rates
- **⚡ Background Jobs**: Automated lead enrichment, email generation, and scheduled sending
- **🔒 Secure**: JWT authentication, rate limiting, input validation, and encrypted credentials

## 🛠️ Tech Stack

### Backend
- **Node.js + Express.js**: RESTful API server
- **MongoDB + Mongoose**: Database with schema validation
- **Groq API**: FREE AI email generation (Llama 3.1 70B)
- **Nodemailer**: Multi-account email sending with rotation
- **Bull Queue + Redis**: Background job processing (optional)
- **JWT**: Secure authentication
- **Winston**: Structured logging

### Frontend
- **Next.js 14**: React framework with App Router
- **TypeScript**: Type-safe development
- **Tailwind CSS**: Utility-first styling
- **Zustand**: State management
- **Recharts**: Analytics visualization
- **React Hook Form + Zod**: Form handling and validation

### Deployment
- **Backend**: Render / Railway (free tier)
- **Frontend**: Vercel (free tier)
- **Database**: MongoDB Atlas (free 512MB)
- **Redis**: Upstash (free tier - optional)

## 📋 Prerequisites

- Node.js 18+ and npm
- MongoDB Atlas account (free)
- Groq API key (free from [console.groq.com](https://console.groq.com))
- Gmail account with App Password for email sending

## 🏁 Quick Start

### 1. Clone Repository

```bash
git clone <repository-url>
cd outreach-ai
```

### 2. Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env with your credentials
# Required: MONGODB_URI, JWT_SECRET, GROQ_API_KEY
nano .env

# Start development server
npm run dev
```

Backend will run on http://localhost:5000

### 3. Frontend Setup

```bash
cd ../frontend

# Install dependencies
npm install

# Copy environment template
cp .env.local.example .env.local

# Edit .env.local
nano .env.local

# Start development server
npm run dev
```

Frontend will run on http://localhost:3000

## 🔐 Environment Variables

### Backend (.env)

```bash
# Required
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/outreachai
JWT_SECRET=your-super-secret-jwt-key-min-32-characters-long
GROQ_API_KEY=gsk_your_groq_api_key

# Optional
BACKEND_URL=http://localhost:5000
FRONTEND_URL=http://localhost:3000
REDIS_URL=redis://default:password@redis-hostname:6379
ENABLE_CRON=false
LOG_LEVEL=info
```

### Frontend (.env.local)

```bash
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_APP_NAME=OutreachAI
```

## 📖 API Documentation

### Authentication

**Register**
```http
POST /api/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePass123",
  "name": "John Doe",
  "company": "Acme Corp"
}
```

**Login**
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePass123"
}
```

### Campaigns

**Create Campaign**
```http
POST /api/campaigns
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Q1 SaaS Outreach",
  "icp": {
    "jobTitles": ["CEO", "CTO", "Founder"],
    "industries": ["SaaS", "Technology"],
    "locations": ["Kazakhstan", "Almaty"]
  },
  "productDescription": "We help B2B companies automate their sales...",
  "targetLeadCount": 50
}
```

**Launch Campaign**
```http
POST /api/campaigns/:id/launch
Authorization: Bearer <token>
```

### Leads

**Get Leads**
```http
GET /api/leads?campaignId=<id>&status=contacted
Authorization: Bearer <token>
```

**Generate AI Email**
```http
POST /api/leads/:id/generate-email
Authorization: Bearer <token>
```

**Send Email**
```http
POST /api/leads/:id/send-email
Authorization: Bearer <token>
```

### Analytics

**Dashboard Overview**
```http
GET /api/analytics/dashboard
Authorization: Bearer <token>
```

**Campaign Analytics**
```http
GET /api/analytics/campaign/:id
Authorization: Bearer <token>
```

## 🔧 Configuration

### Gmail SMTP Setup

1. Enable 2-Factor Authentication on your Gmail account
2. Generate an App Password:
   - Go to Google Account Settings → Security → 2-Step Verification → App Passwords
   - Generate password for "Mail"
3. Add email account in Settings page or via API:

```http
POST /api/auth/email-account
Authorization: Bearer <token>
Content-Type: application/json

{
  "email": "your-email@gmail.com",
  "smtpHost": "smtp.gmail.com",
  "smtpPort": 587,
  "smtpUser": "your-email@gmail.com",
  "smtpPassword": "your-16-char-app-password"
}
```

### Groq API Setup

1. Visit [console.groq.com](https://console.groq.com)
2. Sign up for free account
3. Create API key
4. Add to backend .env: `GROQ_API_KEY=gsk_...`

## 🚀 Deployment

### Backend (Render)

1. Push code to GitHub
2. Create new Web Service on Render
3. Connect repository
4. Configure:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Add environment variables from .env.example
5. Deploy

### Frontend (Vercel)

```bash
cd frontend
vercel
```

Follow prompts and add environment variables.

### Database (MongoDB Atlas)

1. Create free cluster at [mongodb.com/atlas](https://www.mongodb.com/atlas)
2. Whitelist all IPs (0.0.0.0/0) or specific IPs
3. Create database user
4. Get connection string and add to backend .env

## 📊 Free Tier Limits

- **MongoDB Atlas**: 512MB storage
- **Groq API**: Unlimited requests (fair use)
- **Gmail SMTP**: 500 emails/day per account
- **Render/Railway**: 750 hours/month
- **Vercel**: Unlimited deployments
- **Upstash Redis**: 10,000 commands/day (optional)

## 🏗️ Project Structure

```
outreach-ai/
├── backend/
│   ├── models/          # MongoDB schemas
│   ├── routes/          # Express routes
│   ├── services/        # Business logic (AI, email, scraping)
│   ├── jobs/            # Background workers
│   ├── middleware/      # Auth, rate limiting, errors
│   ├── utils/           # Helpers, validators, logger
│   ├── config/          # Database, Redis, constants
│   ├── server.js        # Main server file
│   └── package.json     # Dependencies
│
├── frontend/
│   ├── app/             # Next.js 14 App Router
│   ├── components/      # React components
│   ├── lib/             # Utilities, API client
│   ├── store/           # Zustand state
│   └── package.json     # Dependencies
│
└── README.md
```

## 🔒 Security Features

- ✅ JWT authentication with refresh tokens
- ✅ Password hashing with bcrypt
- ✅ Rate limiting (auth, API, email)
- ✅ Input validation (Zod schemas)
- ✅ SQL/NoSQL injection prevention
- ✅ XSS protection
- ✅ CORS configuration
- ✅ Helmet security headers
- ✅ Environment variable isolation

## 🎯 Workflow

1. **User registers** and adds Gmail SMTP account
2. **Creates campaign** with ICP (job titles, industries, locations)
3. **System finds leads** (demo mode: generates sample data)
4. **Enriches leads** with emails and company data
5. **AI generates** personalized emails for each lead
6. **Schedules sending** during business hours
7. **Tracks engagement** (opens, clicks, replies)
8. **Dashboard shows** real-time analytics

## 🧪 Testing

### Backend

```bash
cd backend

# Test MongoDB connection
node -e "require('./config/database').connectDatabase()"

# Test Groq API
node -e "require('./services/aiGenerator').getGroqClient()"

# Start server
npm run dev
```

### Frontend

```bash
cd frontend

# Run development server
npm run dev

# Build for production
npm run build
npm start
```

## 📝 Notes

### LinkedIn Scraping

The current implementation uses **MOCK DATA** for lead generation. Real LinkedIn scraping:
- Violates LinkedIn Terms of Service
- Requires complex setup (Puppeteer, proxies, stealth)
- High risk of account bans

**Production alternatives:**
- LinkedIn Sales Navigator API (paid)
- Manual CSV import
- Third-party databases (Apollo.io, ZoomInfo)
- Public company directories

### Email Deliverability

To improve deliverability:
- Warm up new email accounts gradually
- Use custom domain (not @gmail.com)
- Implement SPF, DKIM, DMARC records
- Keep sending volume under limits
- Monitor bounce rates
- Allow unsubscribes

## 🤝 Contributing

This is a portfolio/demonstration project. Feel free to fork and customize for your needs.

## 📄 License

MIT License - feel free to use for personal or commercial projects.

## 🆘 Troubleshooting

### MongoDB Connection Failed
- Check connection string format
- Whitelist your IP in Atlas
- Verify network access

### Groq API Errors
- Verify API key is correct
- Check API quota/limits
- Review error logs

### Email Sending Failed
- Confirm Gmail App Password (not regular password)
- Check SMTP settings
- Verify daily limit not reached

### Port Already in Use
```bash
# Kill process on port 5000
lsof -ti:5000 | xargs kill -9
```

## 📞 Support

For issues or questions about this project, please create an issue in the repository.

---

**Built for N Factorial Incubator Application**

Demonstrating full-stack development, AI integration, and production-ready architecture.
