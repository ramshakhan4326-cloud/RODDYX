
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

const Booking = require("./models/Booking");

const app = express();

app.use(cors({
    origin: "https://roddyx.netlify.app"
}));
app.use(express.json());

// Ticket prices controlled by backend
const ticketPrices = {
    men: 1500,
    women: 1000,
    couple: 2000
};

// Test route
app.get("/", (req, res) => {
    res.send("RODDYX Backend is running!");
});

// Create booking API
app.post("/api/bookings", async (req, res) => {
    try {
        const {
            customerName,
            email,
            phone,
            ticketCategory,
            quantity
        } = req.body;

        // Check required fields
        if (
            typeof customerName !== "string" ||
            typeof email !== "string" ||
            typeof phone !== "string" ||
            !ticketCategory ||
            quantity === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "All fields are required."
            });
        }

        // Validate name
        if (
            customerName.trim().length < 2 ||
            customerName.trim().length > 80
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid name."
            });
        }

        // Validate email
        const validEmail =
            /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

        if (!validEmail) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email."
            });
        }

        // Validate phone
        const validPhone = /^[6-9]\d{9}$/.test(phone);

        if (!validPhone) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid 10-digit mobile number."
            });
        }

        // Validate category
        if (!Object.prototype.hasOwnProperty.call(ticketPrices, ticketCategory)) {
            return res.status(400).json({
                success: false,
                message: "Invalid ticket category."
            });
        }

        // Validate quantity
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be between 1 and 10."
            });
        }

        // Get idempotency key
        const idempotencyKey = req.get("Idempotency-Key");

        if (
            typeof idempotencyKey !== "string" ||
            !/^[a-f0-9-]{36}$/i.test(idempotencyKey)
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid booking request key is required."
            });
        }

        // Check whether this request was already processed
        const existingBooking = await Booking.findOne({
            idempotencyKey
        });

        if (existingBooking) {
            return res.status(200).json({
                success: true,
                message: "Booking already exists.",
                booking: {
                    bookingId: existingBooking.bookingId,
                    ticketCategory: existingBooking.ticketCategory,
                    quantity: existingBooking.quantity,
                    attendeeCount: existingBooking.attendeeCount,
                    totalAmount: existingBooking.totalAmount,
                    paymentStatus: existingBooking.paymentStatus
                }
            });
        }

        // Calculate price on backend
        const ticketPrice = ticketPrices[ticketCategory];
        const totalAmount = ticketPrice * quantity;

        const attendeeCount =
            ticketCategory === "couple" ? quantity * 2 : quantity;

        // Save booking in MongoDB
        const booking = await Booking.create({
            idempotencyKey,
            customerName: customerName.trim(),
            email: email.trim().toLowerCase(),
            phone,
            ticketCategory,
            quantity,
            attendeeCount,
            ticketPrice,
            totalAmount,
            paymentStatus: "pending",
            ticketStatus: "pending"
        });

        return res.status(201).json({
            success: true,
            message: "Booking created successfully.",
            booking: {
                bookingId: booking.bookingId,
                ticketCategory: booking.ticketCategory,
                quantity: booking.quantity,
                attendeeCount: booking.attendeeCount,
                totalAmount: booking.totalAmount,
                paymentStatus: booking.paymentStatus
            }
        });

    } catch (error) {
        console.error("Booking Error:", error);

        // Handle simultaneous duplicate requests
        if (error.code === 11000) {
            try {
                const key = req.get("Idempotency-Key");

                const existingBooking = await Booking.findOne({
                    idempotencyKey: key
                });

                if (existingBooking) {
                    return res.status(200).json({
                        success: true,
                        message: "Booking already exists.",
                        booking: {
                            bookingId: existingBooking.bookingId,
                            ticketCategory: existingBooking.ticketCategory,
                            quantity: existingBooking.quantity,
                            attendeeCount: existingBooking.attendeeCount,
                            totalAmount: existingBooking.totalAmount,
                            paymentStatus: existingBooking.paymentStatus
                        }
                    });
                }
            } catch (lookupError) {
                console.error("Duplicate lookup error:", lookupError);
            }
        }

        return res.status(500).json({
            success: false,
            message: "Unable to create booking."
        });
    }
});

// Check MongoDB URI
if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is missing!");
    process.exit(1);
}

// Connect MongoDB and start server
mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log("MongoDB Connected Successfully!");

        const PORT = process.env.PORT || 5000;

        app.listen(PORT, () => {
            console.log(`RODDYX server running on port ${PORT}`);
        });
    })
    .catch((error) => {
        console.error("MongoDB Connection Failed:", error.message);
        process.exit(1);
    });
