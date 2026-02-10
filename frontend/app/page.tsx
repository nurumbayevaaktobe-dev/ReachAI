export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <div className="max-w-5xl w-full text-center">
        <h1 className="text-6xl font-bold mb-6">
          OutreachAI
        </h1>
        <p className="text-2xl text-gray-600 mb-8">
          AI-Powered B2B Sales Outreach Automation
        </p>
        <p className="text-lg text-gray-500 mb-12">
          Find leads, personalize emails, and book meetings automatically with AI
        </p>
        <div className="flex gap-4 justify-center">
          <a
            href="/login"
            className="px-8 py-3 bg-black text-white rounded-lg hover:bg-gray-800 transition"
          >
            Get Started
          </a>
          <a
            href="/dashboard"
            className="px-8 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
          >
            View Dashboard
          </a>
        </div>
        <div className="mt-20 grid grid-cols-3 gap-8 text-left">
          <div className="p-6 border rounded-lg">
            <h3 className="font-bold mb-2">🎯 Smart Lead Finding</h3>
            <p className="text-sm text-gray-600">
              Automatically find and qualify B2B leads matching your ICP
            </p>
          </div>
          <div className="p-6 border rounded-lg">
            <h3 className="font-bold mb-2">✨ AI Personalization</h3>
            <p className="text-sm text-gray-600">
              Generate personalized emails using Groq AI (Llama 3.1 70B)
            </p>
          </div>
          <div className="p-6 border rounded-lg">
            <h3 className="font-bold mb-2">📊 Real-time Analytics</h3>
            <p className="text-sm text-gray-600">
              Track opens, clicks, replies and optimize your campaigns
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}
