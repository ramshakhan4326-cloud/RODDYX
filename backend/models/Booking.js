
const mongoose = require("mongoose");
const crypto = require("crypto");

const bookingSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      unique: true,
      default: () => "ROD-" + crypto.randomBytes(6).toString("hex").toUpperCase()
    },

   idempotencyKey: {
    type: String,
    unique: true,
    sparse: true
    },

    customerName: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },

    phone: {
      type: String,
      required: true
    },

    ticketCategory: {
      type: String,
      enum: ["men", "women", "couple"],
      required: true
    },

    quantity: {
      type: Number,
      required: true,
      min: 1
    },

    attendeeCount: {
      type: Number,
      required: true,
      min: 1
    },

    ticketPrice: {
      type: Number,
      required: true
    },

    totalAmount: {
      type: Number,
      required: true
    },

    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed"],
      default: "pending"
    },

    razorpayOrderId: {
      type: String,
      default: null
    },

    razorpayPaymentId: {
      type: String,
      default: null
    },

    cashfreeOrderId: {
  type: String,
  default: null,
  unique: true,
  sparse: true
},

cashfreePaymentId: {
  type: String,
  default: null
},

paidAt: {
  type: Date,
  default: null
},


ticketEmailStatus: {
  type: String,
  enum: ["pending", "sending",  "sent", "failed"],
  default: "pending"
},

ticketEmailSentAt: {
  type: Date,
  default: null
},


    qrToken: {
      type: String,
      unique: true,
      default: () => crypto.randomBytes(32).toString("hex")
    },

    ticketStatus: {
      type: String,
      enum: ["pending", "valid", "used"],
      default: "pending"
    },

    scannedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Booking", bookingSchema);
