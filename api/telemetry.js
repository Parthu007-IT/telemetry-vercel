import mongoose from "mongoose";

const { MONGODB_URI } = process.env;

// reuse connection across invocations (prevents cold-start reconnects)
let cached = global._mongo;
if (!cached) cached = global._mongo = { conn: null, promise: null };

async function connect() {
  if (cached.conn) return cached.conn;
  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 10000
    }).then((m) => m);
  }
  cached.conn = await cached.promise;

  // create model once
  if (!mongoose.models.Telemetry) {
    const schema = new mongoose.Schema({
      taxiId: String,
      ts: Date,
      location: { lat: Number, lng: Number },
      speedKmh: Number,
      batteryPct: Number,
      health: String
    }, { timestamps: true });
    schema.index({ taxiId: 1, ts: -1 });
    mongoose.model("Telemetry", schema);
  }
  return cached.conn;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Use POST" });
    return;
  }
  try {
    if (!MONGODB_URI) throw new Error("MONGODB_URI missing");
    await connect();
    const Telemetry = mongoose.model("Telemetry");

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    if (!body.ts) body.ts = new Date().toISOString();

    const doc = await Telemetry.create(body);
    res.status(201).json({ ok: true, id: String(doc._id) });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
}
