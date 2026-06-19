import { useState, useEffect, useRef } from "react";

// ─── Groq AI call ───────────────────────────────────────────────────────────
const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY;

async function callGroq(prompt) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: "llama3-8b-8192",
      messages: [
        {
          role: "system",
          content:
            "You are a certified clinical nutritionist and AI diet planner. " +
            "Generate detailed, structured 7-day meal plans in clean markdown. " +
            "Always include: Daily Calories, Macros (Protein/Carbs/Fats), " +
            "Breakfast, Lunch, Evening Snack, Dinner, and Hydration advice. " +
            "Keep food suggestions practical, culturally sensitive, and delicious.",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.7,
      max_tokens: 2000,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.choices[0].message.content;
}

// ─── Simple markdown → JSX renderer ─────────────────────────────────────────
function MarkdownOutput({ text }) {
  const lines = text.split("\n");
  const elements = [];
  let ulBuffer = [];

  const flushList = (key) => {
    if (ulBuffer.length) {
      elements.push(
        <ul key={`ul-${key}`}>
          {ulBuffer.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );
      ulBuffer = [];
    }
  };

  lines.forEach((line, i) => {
    if (line.startsWith("## ")) {
      flushList(i);
      elements.push(<h2 key={i}>{line.replace("## ", "")}</h2>);
    } else if (line.startsWith("### ")) {
      flushList(i);
      elements.push(<h3 key={i}>{line.replace("### ", "")}</h3>);
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      ulBuffer.push(line.replace(/^[-*] /, ""));
    } else if (line.startsWith("**") && line.endsWith("**")) {
      flushList(i);
      elements.push(<p key={i}><strong>{line.replace(/\*\*/g, "")}</strong></p>);
    } else if (line.trim()) {
      flushList(i);
      elements.push(<p key={i}>{line}</p>);
    } else {
      flushList(i);
    }
  });
  flushList("end");
  return <div className="diet-output">{elements}</div>;
}

// ─── Diet Plan Modal ──────────────────────────────────────────────────────────
function DietPlanModal({ plan, loading, error, onClose, formData }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-primary to-secondary">
          <div>
            <h2 className="text-white font-bold text-xl">Your Personalized Diet Plan</h2>
            {formData && (
              <p className="text-white/80 text-sm mt-1">
                {formData.goal} • {formData.age}y • {formData.weight}kg • {formData.dietType}
              </p>
            )}
          </div>
          <button onClick={onClose}
            className="text-white/80 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 p-6">
          {loading && (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
              <p className="text-on-surface-variant font-medium">
                Crafting your personalized plan with AI...
              </p>
            </div>
          )}
          {error && !loading && (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <span className="material-symbols-outlined text-error text-5xl">error</span>
              <p className="text-error font-medium">{error}</p>
              <p className="text-on-surface-variant text-sm">Check your API key or network and try again.</p>
            </div>
          )}
          {plan && !loading && <MarkdownOutput text={plan} />}
        </div>

        {/* Footer */}
        {plan && !loading && (
          <div className="px-6 py-4 border-t border-outline-variant flex gap-3">
            <button
              onClick={() => {
                const blob = new Blob([plan], { type: "text/plain" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url; a.download = "VitalFlow-DietPlan.txt"; a.click();
                URL.revokeObjectURL(url);
              }}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-full text-sm font-medium hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-base">download</span> Download Plan
            </button>
            <button onClick={onClose}
              className="px-4 py-2 border border-outline-variant text-on-surface-variant rounded-full text-sm font-medium hover:bg-surface-container transition-colors">
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Generate Diet Form (Hero section CTA) ───────────────────────────────────
function GenerateForm({ onGenerate }) {
  const [form, setForm] = useState({
    age: "", weight: "", height: "", gender: "male",
    goal: "Weight Loss", activityLevel: "Moderate", dietType: "Balanced",
    allergies: "", medicalConditions: "",
  });
  const [open, setOpen] = useState(false);

  const goals = ["Weight Loss", "Muscle Gain", "Maintenance", "Renal Diet", "Diabetic-Friendly", "Keto", "Vegan"];
  const activities = ["Sedentary", "Light", "Moderate", "Active", "Very Active"];
  const diets = ["Balanced", "Vegetarian", "Vegan", "Keto", "Paleo", "Mediterranean", "Gluten-Free"];

  const handleSubmit = (e) => {
    e.preventDefault();
    setOpen(false);
    const prompt =
      `Create a detailed 7-day diet plan for a ${form.age}-year-old ${form.gender}, ` +
      `weighing ${form.weight}kg, height ${form.height}cm, ` +
      `goal: ${form.goal}, activity level: ${form.activityLevel}, ` +
      `diet preference: ${form.dietType}. ` +
      (form.allergies ? `Food allergies/intolerances: ${form.allergies}. ` : "") +
      (form.medicalConditions ? `Medical conditions: ${form.medicalConditions}. ` : "") +
      `Include daily calorie targets, macros, and practical meal suggestions with Indian/global food options.`;
    onGenerate(prompt, form);
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="px-xl py-md bg-primary text-on-primary rounded-full font-label-md text-label-md shadow-xl hover:scale-105 transition-transform flex items-center gap-sm">
        Get Started <span className="material-symbols-outlined">arrow_forward</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative z-10 bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-gradient-to-r from-primary to-secondary px-6 py-4 flex justify-between items-center rounded-t-3xl">
              <h2 className="text-white font-bold text-xl">Build Your Diet Plan</h2>
              <button onClick={() => setOpen(false)}
                className="text-white/80 hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">Age *</label>
                  <input type="number" min="10" max="100" required placeholder="e.g. 25"
                    value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })}
                    className="w-full px-3 py-2 border border-outline-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">Gender *</label>
                  <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="w-full px-3 py-2 border border-outline-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40">
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">Weight (kg) *</label>
                  <input type="number" min="20" max="300" required placeholder="e.g. 70"
                    value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })}
                    className="w-full px-3 py-2 border border-outline-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">Height (cm) *</label>
                  <input type="number" min="100" max="250" required placeholder="e.g. 175"
                    value={form.height} onChange={(e) => setForm({ ...form, height: e.target.value })}
                    className="w-full px-3 py-2 border border-outline-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">Health Goal *</label>
                <div className="flex flex-wrap gap-2">
                  {goals.map((g) => (
                    <button type="button" key={g}
                      onClick={() => setForm({ ...form, goal: g })}
                      className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                        form.goal === g
                          ? "bg-primary text-white border-primary"
                          : "border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary"
                      }`}>{g}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">Activity Level *</label>
                <div className="flex flex-wrap gap-2">
                  {activities.map((a) => (
                    <button type="button" key={a}
                      onClick={() => setForm({ ...form, activityLevel: a })}
                      className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                        form.activityLevel === a
                          ? "bg-secondary text-white border-secondary"
                          : "border-outline-variant text-on-surface-variant hover:border-secondary hover:text-secondary"
                      }`}>{a}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">Diet Preference *</label>
                <select value={form.dietType} onChange={(e) => setForm({ ...form, dietType: e.target.value })}
                  className="w-full px-3 py-2 border border-outline-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40">
                  {diets.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  Allergies / Intolerances <span className="font-normal opacity-60">(optional)</span>
                </label>
                <input type="text" placeholder="e.g. nuts, dairy, gluten"
                  value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                  className="w-full px-3 py-2 border border-outline-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  Medical Conditions <span className="font-normal opacity-60">(optional)</span>
                </label>
                <input type="text" placeholder="e.g. diabetes, hypertension"
                  value={form.medicalConditions} onChange={(e) => setForm({ ...form, medicalConditions: e.target.value })}
                  className="w-full px-3 py-2 border border-outline-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
              </div>
              <button type="submit"
                className="w-full py-3 bg-gradient-to-r from-primary to-secondary text-white rounded-full font-semibold text-sm shadow-lg hover:scale-105 transition-transform flex items-center justify-center gap-2">
                <span className="material-symbols-outlined text-base">auto_awesome</span>
                Generate My AI Diet Plan
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

// ─── Navbar ───────────────────────────────────────────────────────────────────
function Navbar({ onGetStarted }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  return (
    <nav className="fixed top-0 w-full z-50 bg-surface/70 backdrop-blur-xl border-b border-white/20 shadow-sm transition-all duration-300">
      <div className="flex justify-between items-center px-margin-desktop py-md max-w-7xl mx-auto">
        <div className="flex items-center gap-xl">
          <a href="#" className="font-display-lg text-display-lg bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            VitalFlow
          </a>
          <div className="hidden md:flex gap-lg items-center">
            {["Dashboard", "Diet Plan", "Recipes", "Health Tips"].map((item) => (
              <a key={item} href="#"
                className="font-label-md text-label-md text-on-surface-variant hover:text-primary transition-colors">
                {item}
              </a>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-md">
          <button onClick={() => setDark(!dark)}
            className="material-symbols-outlined p-sm hover:bg-white/10 rounded-full transition-all duration-300">
            {dark ? "light_mode" : "dark_mode"}
          </button>
          <button className="hidden sm:block font-label-md text-label-md text-on-surface-variant hover:text-primary px-md py-sm transition-all duration-300">
            Login
          </button>
          <button onClick={onGetStarted}
            className="bg-primary text-on-primary font-label-md text-label-md px-lg py-sm rounded-full shadow-lg hover:scale-95 active:scale-90 transition-all duration-300">
            Get Started
          </button>
        </div>
      </div>
    </nav>
  );
}

// ─── Hero Section ─────────────────────────────────────────────────────────────
function HeroSection({ onGetStarted }) {
  return (
    <header className="relative min-h-screen flex items-center pt-24 overflow-hidden bg-background">
      {/* Subtle gradient bg */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-secondary/5 pointer-events-none" />
      <div className="relative z-10 max-w-7xl mx-auto px-margin-desktop grid md:grid-cols-2 gap-xl items-center w-full">
        <div className="reveal active">
          <span className="inline-block py-xs px-md bg-primary-container/20 text-on-primary-container rounded-full font-label-sm text-label-sm mb-md">
            AI-POWERED NUTRITION
          </span>
          <h1 className="font-display-lg text-display-lg-mobile md:text-display-lg leading-tight mb-md">
            Your Personal <span className="gradient-text">AI Diet Planner</span>
          </h1>
          <p className="font-body-lg text-body-lg text-on-surface-variant mb-xl max-w-lg">
            Generate personalized healthy meal plans that adapt to your lifestyle, body goals, and medical history with clinical precision.
          </p>
          <div className="flex flex-wrap gap-md">
            <GenerateForm onGenerate={onGetStarted} />
            <a href="#features"
              className="px-xl py-md bg-white/50 backdrop-blur-md border border-outline-variant text-primary rounded-full font-label-md text-label-md hover:bg-white/80 transition-all">
              Explore Features
            </a>
          </div>
          <div className="mt-xl flex items-center gap-md">
            <div className="flex -space-x-4">
              {["bg-slate-200", "bg-slate-300", "bg-slate-400"].map((c, i) => (
                <div key={i} className={`w-10 h-10 rounded-full border-2 border-white ${c}`} />
              ))}
            </div>
            <p className="font-label-sm text-label-sm text-on-surface-variant">
              Trusted by 20,000+ health professionals
            </p>
          </div>
        </div>
        <div className="reveal active relative flex justify-center items-center">
          <div className="absolute w-[120%] h-[120%] bg-primary/5 rounded-full blur-3xl" />
          <img
            className="floating max-w-full h-auto z-10 drop-shadow-2xl"
            src="https://lh3.googleusercontent.com/aida-public/AB6AXuCi1f1-E69fR9LhGXSWOMGXjj45OZVJyHG76P7hp7ULx0VvJM-dgec3w6kCrVc11DMaCUlRMMD2jnRx10pgLNSSLxRpUtS8rt4HJcaWYXlaD6-FwsUzoTjEovJjptdEoR8sN6GNfEO4Nl5acvG7snoN9kZhtzdbXnRgP39iiUKxdgfKy0Uf0FJR5ntnCMFcrj5bG_4tx0fyfKg0kTbzk1XJdqINxj7QgjoiZA6wnoTnCBXEyB4XHC0XHm5objPBpYJkr8kbSaft25cm"
            alt="Fresh healthy vegetables and fruits floating artistically"
          />
        </div>
      </div>
    </header>
  );
}

// ─── Features Bento Grid ──────────────────────────────────────────────────────
const FEATURES = [
  { icon: "restaurant_menu", title: "Personalized Diet Plans", desc: "AI-generated plans tailored to your specific metabolic rate and goals.", color: "primary" },
  { icon: "calculate", title: "BMI & Calorie Tracker", desc: "Precise tracking of your body metrics and daily energy expenditure.", color: "secondary" },
  { icon: "monitoring", title: "Real-time Progress", desc: "Visualize your health journey with interactive medical-grade charts.", color: "tertiary" },
  { icon: "medical_services", title: "Clinical Integration", desc: "Sync your data with major wearable devices and health apps.", color: "primary" },
  { icon: "grocery", title: "Smart Grocery Lists", desc: "Auto-generated lists based on your weekly meal selections.", color: "secondary" },
  { icon: "psychology", title: "Mental Well-being", desc: "Resources for mindful eating and stress management protocols.", color: "tertiary" },
  { icon: "forum", title: "Expert Support", desc: "24/7 access to AI nutritional coaches and diet experts.", color: "primary" },
  { icon: "star", title: "Recipe Discovery", desc: "Thousands of curated recipes that fit your specific macros.", color: "secondary" },
];

const colorMap = {
  primary: { bg: "bg-primary-container/20", text: "text-primary", hover: "group-hover:bg-primary" },
  secondary: { bg: "bg-secondary-container/20", text: "text-secondary", hover: "group-hover:bg-secondary" },
  tertiary: { bg: "bg-tertiary-container/20", text: "text-tertiary", hover: "group-hover:bg-tertiary" },
};

function FeaturesSection() {
  return (
    <section id="features" className="py-xl bg-surface-container-low/50">
      <div className="max-w-7xl mx-auto px-margin-desktop">
        <div className="text-center mb-xl">
          <h2 className="font-headline-lg text-headline-lg mb-sm">Revolutionize Your Nutrition</h2>
          <p className="text-on-surface-variant max-w-2xl mx-auto">Science-backed tools to help you reach your peak performance.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter">
          {FEATURES.map((f, i) => {
            const c = colorMap[f.color];
            return (
              <div key={f.title}
                className="glass-card p-lg rounded-xl hover:translate-y-[-8px] transition-all duration-300 group"
                style={{ transitionDelay: `${i * 50}ms` }}>
                <div className={`w-12 h-12 ${c.bg} ${c.text} rounded-lg flex items-center justify-center mb-md ${c.hover} group-hover:text-white transition-colors`}>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>
                    {f.icon}
                  </span>
                </div>
                <h3 className="font-headline-md text-headline-md mb-xs">{f.title}</h3>
                <p className="text-on-surface-variant font-body-md">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ─── How It Works ─────────────────────────────────────────────────────────────
const STEPS = [
  { n: "01", title: "Enter Details", desc: "Input your age, weight, and health goals into our secure portal." },
  { n: "02", title: "Calculate", desc: "Our AI analyzes your data against clinical nutrition standards." },
  { n: "03", title: "Generate", desc: "Receive a custom 7-day meal plan with recipes and shopping lists." },
  { n: "04", title: "Follow", desc: "Track your progress and adjust in real-time as your body changes." },
];

function HowItWorksSection() {
  return (
    <section className="py-xl">
      <div className="max-w-7xl mx-auto px-margin-desktop">
        <h2 className="font-headline-lg text-headline-lg mb-xl text-center">Simple Steps to a Healthier You</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-xl relative">
          {STEPS.map((s, i) => (
            <div key={s.n} className="flex flex-col items-center text-center group"
              style={{ transitionDelay: `${i * 150}ms` }}>
              <div className={`w-16 h-16 rounded-full bg-primary text-on-primary flex items-center justify-center font-headline-md text-headline-md mb-md relative z-10 ${i < 3 ? "step-line hidden md:flex" : ""}`}>
                {s.n}
              </div>
              {i < 3 && (
                <div className="w-16 h-16 rounded-full bg-primary text-on-primary flex items-center justify-center font-headline-md text-headline-md mb-md md:hidden">
                  {s.n}
                </div>
              )}
              {i === 3 && (
                <div className="w-16 h-16 rounded-full bg-primary text-on-primary flex items-center justify-center font-headline-md text-headline-md mb-md">
                  {s.n}
                </div>
              )}
              <h3 className="font-headline-md text-headline-md mb-xs">{s.title}</h3>
              <p className="text-on-surface-variant px-md">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Testimonials ─────────────────────────────────────────────────────────────
const TESTIMONIALS = [
  { quote: '"VitalFlow completely changed my relationship with food. The AI plans are so easy to follow and actually delicious."', name: "Sarah Jenkins", role: "Fitness Coach", bg: "bg-slate-400" },
  { quote: '"As a busy executive, I never had time to plan meals. VitalFlow takes the thinking out of it and keeps me energized."', name: "David Chen", role: "CEO, TechFlow", bg: "bg-slate-500" },
  { quote: '"The medical diet options are incredible. My diabetes has been much better controlled since I started using VitalFlow."', name: "Priya Sharma", role: "Diabetic Patient", bg: "bg-emerald-400" },
];

function TestimonialsSection() {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIdx((p) => (p + 1) % TESTIMONIALS.length), 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <section className="py-xl bg-surface-container overflow-hidden">
      <div className="max-w-7xl mx-auto px-margin-desktop">
        <h2 className="font-headline-lg text-headline-lg text-center mb-xl">Success Stories</h2>
        <div className="relative">
          <div className="overflow-hidden">
            <div className="flex transition-transform duration-500 ease-in-out gap-gutter"
              style={{ transform: `translateX(calc(-${idx * 100}% - ${idx * 20}px))` }}>
              {TESTIMONIALS.map((t) => (
                <div key={t.name} className="min-w-full md:min-w-[calc(50%-10px)] glass-card p-lg rounded-2xl flex-shrink-0">
                  <div className="flex gap-xs text-tertiary mb-sm">
                    {[...Array(5)].map((_, i) => (
                      <span key={i} className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                    ))}
                  </div>
                  <p className="font-body-lg text-body-lg italic mb-md text-on-surface">{t.quote}</p>
                  <div className="flex items-center gap-md">
                    <div className={`w-12 h-12 rounded-full ${t.bg}`} />
                    <div>
                      <p className="font-label-md text-label-md">{t.name}</p>
                      <p className="text-label-sm text-on-surface-variant">{t.role}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-center gap-2 mt-6">
            {TESTIMONIALS.map((_, i) => (
              <button key={i} onClick={() => setIdx(i)}
                className={`w-2 h-2 rounded-full transition-all ${i === idx ? "bg-primary w-6" : "bg-outline-variant"}`} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── FAQ ──────────────────────────────────────────────────────────────────────
const FAQS = [
  { q: "How accurate is the AI planning?", a: "Our AI is trained on over 500,000 clinical nutrition data points and adheres to WHO and FDA dietary guidelines." },
  { q: "Can I use it for specific medical diets?", a: "Yes, you can toggle settings for Diabetic-friendly, Renal-friendly, Gluten-Free, Keto, and more when generating your plan." },
  { q: "Is my health data secure?", a: "All health data is encrypted end-to-end and never sold to third parties. We comply with HIPAA standards." },
  { q: "How often can I regenerate my plan?", a: "You can regenerate your personalized plan as many times as you need as your goals evolve." },
];

function FAQSection() {
  const [open, setOpen] = useState(null);
  return (
    <section className="py-xl">
      <div className="max-w-3xl mx-auto px-margin-mobile">
        <h2 className="font-headline-lg text-headline-lg text-center mb-xl">Frequently Asked Questions</h2>
        <div className="space-y-md">
          {FAQS.map((f, i) => (
            <div key={f.q} className="border border-outline-variant rounded-xl overflow-hidden">
              <button
                className="w-full p-md text-left flex justify-between items-center hover:bg-surface-container transition-colors"
                onClick={() => setOpen(open === i ? null : i)}>
                <span className="font-headline-md text-headline-md">{f.q}</span>
                <span className="material-symbols-outlined transition-transform duration-300"
                  style={{ transform: open === i ? "rotate(180deg)" : "rotate(0deg)" }}>
                  expand_more
                </span>
              </button>
              {open === i && (
                <div className="p-md bg-surface-container-low text-on-surface-variant font-body-md border-t border-outline-variant">
                  {f.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Newsletter ───────────────────────────────────────────────────────────────
function NewsletterSection() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const handleSubmit = (e) => {
    e.preventDefault();
    if (email) { setSent(true); setEmail(""); }
  };
  return (
    <section className="py-xl">
      <div className="max-w-7xl mx-auto px-margin-desktop">
        <div className="bg-primary rounded-3xl p-xl overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary to-secondary opacity-90 rounded-3xl" />
          <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-xl">
            <div className="max-w-md">
              <h2 className="font-headline-lg text-headline-lg text-on-primary mb-md">Ready to start your flow?</h2>
              <p className="text-on-primary/80 font-body-md">Join 50k+ subscribers getting weekly science-backed health tips and exclusive meal plans.</p>
            </div>
            {sent ? (
              <div className="flex items-center gap-3 bg-white/20 rounded-2xl px-6 py-4">
                <span className="material-symbols-outlined text-white text-3xl">check_circle</span>
                <p className="text-white font-medium">You&apos;re subscribed!</p>
              </div>
            ) : (
              <form className="flex w-full max-w-lg gap-sm" onSubmit={handleSubmit}>
                <input type="email" required placeholder="Your email address" value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="flex-grow px-lg py-md rounded-full bg-white/20 border-none text-white placeholder-white/60 focus:ring-2 focus:ring-white/50 focus:outline-none" />
                <button type="submit"
                  className="px-xl py-md bg-white text-primary rounded-full font-label-md text-label-md hover:scale-105 active:scale-95 transition-all">
                  Subscribe
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Footer ───────────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer className="w-full bg-surface-container-lowest border-t border-outline-variant/10">
      <div className="flex flex-col md:flex-row justify-between items-center px-margin-desktop py-lg max-w-7xl mx-auto gap-md">
        <div className="flex flex-col gap-sm">
          <span className="font-headline-md text-headline-md text-on-surface">VitalFlow</span>
          <p className="font-label-sm text-label-sm text-on-surface-variant">© 2025 VitalFlow Premium Health. All rights reserved.</p>
        </div>
        <div className="flex flex-wrap justify-center gap-lg">
          {["Privacy Policy", "Terms of Service", "Contact Support", "Health Disclaimer"].map((l) => (
            <a key={l} href="#" className="font-label-sm text-label-sm text-on-surface-variant hover:text-primary transition-colors">{l}</a>
          ))}
        </div>
        <div className="flex gap-md">
          <button className="material-symbols-outlined text-secondary hover:text-primary transition-colors">share</button>
          <button className="material-symbols-outlined text-secondary hover:text-primary transition-colors">contact_support</button>
        </div>
      </div>
    </footer>
  );
}

// ─── Root App ─────────────────────────────────────────────────────────────────
function App() {
  const [modal, setModal] = useState({ open: false, plan: "", loading: false, error: "", formData: null });

  // Scroll reveal
  useEffect(() => {
    const revealEls = () => {
      document.querySelectorAll(".reveal").forEach((el) => {
        if (el.getBoundingClientRect().top < window.innerHeight - 100) {
          el.classList.add("active");
        }
      });
    };
    window.addEventListener("scroll", revealEls);
    revealEls();
    return () => window.removeEventListener("scroll", revealEls);
  }, []);

  const handleGenerate = async (prompt, formData) => {
    setModal({ open: true, plan: "", loading: true, error: "", formData });
    try {
      const plan = await callGroq(prompt);
      setModal({ open: true, plan, loading: false, error: "", formData });
    } catch (err) {
      setModal({ open: true, plan: "", loading: false, error: err.message, formData });
    }
  };

  const closeModal = () =>
    setModal((prev) => ({ ...prev, open: false }));

  // Expose a trigger for the Navbar "Get Started" button
  const navbarGetStarted = () => {
    // scroll to hero and click the GenerateForm — simplest: just open the form
    document.getElementById("hero-get-started-trigger")?.click();
  };

  return (
    <div className="bg-background text-on-surface font-body-md overflow-x-hidden">
      <Navbar onGetStarted={navbarGetStarted} />

      {/* Hidden trigger so Navbar "Get Started" can fire the form */}
      <span id="hero-get-started-trigger" className="hidden" />

      <HeroSection onGetStarted={handleGenerate} />
      <FeaturesSection />
      <HowItWorksSection />
      <TestimonialsSection />
      <FAQSection />
      <NewsletterSection />
      <Footer />

      {modal.open && (
        <DietPlanModal
          plan={modal.plan}
          loading={modal.loading}
          error={modal.error}
          formData={modal.formData}
          onClose={closeModal}
        />
      )}
    </div>
  );
}

export default App;
