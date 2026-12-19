
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";

// ==================================
// EXPRESS APP CONFIGURATION
// ==================================

const app = express();

const PORT = Number(process.env.PORT || 5000);
const JWT_SECRET = process.env.JWT_SECRET;
const mongoURI = process.env.MONGODB_URI;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error(
    "Set JWT_SECRET to at least 32 characters in server/.env"
  );
  process.exit(1);
}

if (!mongoURI) {
  console.error("Set MONGODB_URI in server/.env");
  process.exit(1);
}

// ==================================
// MIDDLEWARE
// ==================================

app.disable("x-powered-by");

app.use(helmet());

const origins = (
  process.env.CLIENT_URL || "http://localhost:5173"
)
  .split(",")
  .map((s) => s.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || origins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin not allowed"));
    },
    credentials: false,
  })
);

app.use(express.json({ limit: "40kb" }));

app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 150,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  })
);

// ==================================
// USER MODEL
// ==================================

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      maxlength: 70,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    passwordHash: {
      type: String,
      required: true,
    },

    favorites: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model("User", userSchema);

// ==================================
// TOOL ACTIVITY MODEL
// ==================================

const eventSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    tool: {
      type: String,
      required: true,
      maxlength: 60,
    },

    action: {
      type: String,
      enum: ["opened", "completed"],
      default: "opened",
    },
  },
  {
    timestamps: true,
  }
);

const Event = mongoose.model("ToolEvent", eventSchema);

// ==================================
// FEEDBACK MODEL
// ==================================

const feedbackSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    message: {
      type: String,
      required: true,
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
  }
);

const Feedback = mongoose.model(
  "Feedback",
  feedbackSchema
);

// ==================================
// HELPER FUNCTIONS
// ==================================

const safeUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  favorites: user.favorites,
});

const token = (user) => {
  return jwt.sign(
    {
      sub: String(user._id),
    },
    JWT_SECRET,
    {
      expiresIn: "7d",
    }
  );
};

// ==================================
// AUTHENTICATION MIDDLEWARE
// ==================================

const auth = async (req, res, next) => {
  try {
    const value = req.headers.authorization || "";

    if (!value.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Sign in required",
      });
    }

    const decoded = jwt.verify(
      value.slice(7),
      JWT_SECRET
    );

    req.user = await User.findById(decoded.sub);

    if (!req.user) {
      return res.status(401).json({
        error: "Account not found",
      });
    }

    next();
  } catch {
    return res.status(401).json({
      error: "Invalid or expired session",
    });
  }
};

// ==================================
// VALIDATION SCHEMAS
// ==================================

const authSchema = z.object({
  email: z
    .string()
    .email()
    .max(160)
    .transform((s) => s.toLowerCase().trim()),

  password: z.string().min(8).max(128),
});

const registerSchema = authSchema.extend({
  name: z.string().trim().min(2).max(70),
});

const parse = (schema, data, res) => {
  const result = schema.safeParse(data);

  if (!result.success) {
    res.status(400).json({
      error:
        result.error.issues[0]?.message ||
        "Invalid input",
    });

    return null;
  }

  return result.data;
};

// ==================================
// HEALTH CHECK API
// ==================================

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    service: "ToolNest API",
    database:
      mongoose.connection.readyState === 1
        ? "connected"
        : "disconnected",
  });
});

// ==================================
// REGISTER API
// ==================================

app.post(
  "/api/auth/register",
  async (req, res, next) => {
    try {
      const data = parse(
        registerSchema,
        req.body,
        res
      );

      if (!data) return;

      const existing = await User.exists({
        email: data.email,
      });

      if (existing) {
        return res.status(409).json({
          error: "Email already registered",
        });
      }

      const passwordHash = await bcrypt.hash(
        data.password,
        12
      );

      const user = await User.create({
        name: data.name,
        email: data.email,
        passwordHash,
      });

      res.status(201).json({
        token: token(user),
        user: safeUser(user),
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          error: "Email already registered",
        });
      }

      next(error);
    }
  }
);

// ==================================
// LOGIN API
// ==================================

app.post(
  "/api/auth/login",
  async (req, res, next) => {
    try {
      const data = parse(
        authSchema,
        req.body,
        res
      );

      if (!data) return;

      const user = await User.findOne({
        email: data.email,
      });

      if (
        !user ||
        !(await bcrypt.compare(
          data.password,
          user.passwordHash
        ))
      ) {
        return res.status(401).json({
          error: "Invalid email or password",
        });
      }

      res.json({
        token: token(user),
        user: safeUser(user),
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==================================
// GET CURRENT USER
// ==================================

app.get("/api/auth/me", auth, (req, res) => {
  res.json({
    user: safeUser(req.user),
  });
});

// ==================================
// SAVE FAVORITE TOOLS
// ==================================

app.put(
  "/api/me/favorites",
  auth,
  async (req, res, next) => {
    try {
      const data = parse(
        z.object({
          favorites: z
            .array(
              z
                .string()
                .regex(/^[a-z0-9-]{1,60}$/)
            )
            .max(50),
        }),
        req.body,
        res
      );

      if (!data) return;

      req.user.favorites = [
        ...new Set(data.favorites),
      ];

      await req.user.save();

      res.json({
        favorites: req.user.favorites,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==================================
// SAVE TOOL ACTIVITY
// ==================================

app.post(
  "/api/me/events",
  auth,
  async (req, res, next) => {
    try {
      const data = parse(
        z.object({
          tool: z
            .string()
            .regex(/^[a-z0-9-]{1,60}$/),

          action: z
            .enum(["opened", "completed"])
            .default("opened"),
        }),
        req.body,
        res
      );

      if (!data) return;

      await Event.create({
        user: req.user._id,
        ...data,
      });

      res.status(201).json({
        ok: true,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==================================
// USER DASHBOARD API
// ==================================

app.get(
  "/api/me/dashboard",
  auth,
  async (req, res, next) => {
    try {
      const events = await Event.find({
        user: req.user._id,
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

      const counts = {};

      for (const event of events) {
        counts[event.tool] =
          (counts[event.tool] || 0) + 1;
      }

      const topTools = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([tool, count]) => ({
          tool,
          count,
        }));

      const recent = events
        .slice(0, 12)
        .map((event) => ({
          tool: event.tool,
          action: event.action,
          date: event.createdAt,
        }));

      res.json({
        user: safeUser(req.user),
        totalRecentEvents: events.length,
        topTools,
        recent,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==================================
// FEEDBACK API
// ==================================

app.post(
  "/api/me/feedback",
  auth,
  async (req, res, next) => {
    try {
      const data = parse(
        z.object({
          message: z
            .string()
            .trim()
            .min(10)
            .max(1000),
        }),
        req.body,
        res
      );

      if (!data) return;

      await Feedback.create({
        user: req.user._id,
        message: data.message,
      });

      res.status(201).json({
        ok: true,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==================================
// ERROR HANDLER
// ==================================

app.use((err, req, res, next) => {
  console.error(err);

  res.status(500).json({
    error: "Server error. Please try again.",
  });
});

// ==================================
// MONGODB CONNECTION & SERVER
// ==================================

try {
  await mongoose.connect(mongoURI, {
    serverSelectionTimeoutMS: 12000,
  });

  console.log("MongoDB connected successfully");

  app.listen(PORT, () => {
    console.log(
      `ToolNest API running on http://localhost:${PORT}`
    );
  });
} catch (error) {
  console.error(
    "MongoDB connection failed:",
    error.message
  );

  process.exit(1);
}
