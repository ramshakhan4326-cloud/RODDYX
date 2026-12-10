
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { Cashfree } = require("cashfree-pg");
require("dotenv").config();

const multer = require("multer");
const { Readable } = require("stream");

// Check Cashfree credentials
if (
    !process.env.CASHFREE_CLIENT_ID ||
    !process.env.CASHFREE_CLIENT_SECRET
) {
    throw new Error("Cashfree credentials are missing!");
}

// Initialize Cashfree
const cashfree = new Cashfree(
    Cashfree.SANDBOX,
    process.env.CASHFREE_CLIENT_ID,
    process.env.CASHFREE_CLIENT_SECRET
);

const Booking = require("./models/Booking");

const app = express();

// Brevo email configuration
if (!process.env.BREVO_API_KEY) {
    throw new Error("BREVO_API_KEY is missing!");
}

// PDF upload configuration
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024
    }
});


// Send ticket email through Brevo
async function sendTicketEmail(bookingId, pdfBuffer) {
    let claimedBooking = null;

    try {
        // Claim email sending atomically to prevent duplicates
        claimedBooking = await Booking.findOneAndUpdate(
            {
                bookingId,
                paymentStatus: "paid",
                ticketStatus: "valid",
                ticketEmailStatus: {
                    $in: ["pending", "failed"]
                }
            },
            {
                $set: {
                    ticketEmailStatus: "sending"
                }
            },
            {
                new: true
            }
        );

        if (!claimedBooking) {
            const existingBooking = await Booking.findOne({ bookingId });

            if (!existingBooking) {
                throw new Error("Booking not found.");
            }

            return {
                success: existingBooking.ticketEmailStatus === "sent",
                message: "Email already sent or currently being processed."
            };
        }

        if (!pdfBuffer || !Buffer.isBuffer(pdfBuffer)) {
            throw new Error("Valid PDF attachment is required.");
        }

        const emailPayload = {
            sender: {
                name: "RODDYX",
                email: process.env.BREVO_SENDER_EMAIL
            },
            to: [
                {
                    email: claimedBooking.email,
                    name: claimedBooking.customerName
                }
            ],
            templateId: Number(process.env.BREVO_TEMPLATE_ID),
            params: {
                bookingId: claimedBooking.bookingId,
                ticketCategory: claimedBooking.ticketCategory,
                quantity: claimedBooking.quantity,
                totalAmount: claimedBooking.totalAmount
            },
            attachment: [
                {
                    name: `RODDYX-Ticket-${claimedBooking.bookingId}.pdf`,
                    content: pdfBuffer.toString("base64")
                }
            ]
        };

        const response = await fetch(
            "https://api.brevo.com/v3/smtp/email",
            {
                method: "POST",
                headers: {
                    "api-key": process.env.BREVO_API_KEY,
                    "Content-Type": "application/json",
                    "accept": "application/json"
                },
                body: JSON.stringify(emailPayload)
            }
        );

        const responseText = await response.text();

let responseData = {};

try {
    responseData = JSON.parse(responseText);
} catch {
    responseData = { message: responseText };
}

if (!response.ok) {
    console.error("Brevo API Response:", responseText);

    throw new Error(
        responseData.message || "Brevo email sending failed."
    );
}

        await Booking.updateOne(
            { _id: claimedBooking._id },
            {
                $set: {
                    ticketEmailStatus: "sent",
                    ticketEmailSentAt: new Date()
                }
            }
        );

        console.log("Ticket email sent:", claimedBooking.email);

        return {
            success: true,
            message: "Ticket email sent successfully."
        };

    } catch (error) {
        console.error("Brevo Email Error:", error.message);

        if (claimedBooking) {
            await Booking.updateOne(
                { _id: claimedBooking._id },
                {
                    $set: {
                        ticketEmailStatus: "failed"
                    }
                }
            );
        }

        return {
            success: false,
            message: "Ticket email could not be sent."
        };
    }
}



app.use(cors({
    origin: [
        "http://localhost:5173",
        "https://roddyx.netlify.app"
    ]
}));
app.use("/api/webhooks/cashfree", express.raw({ type: "application/json" }));

app.use(express.json());


// Receive PDF and send ticket email
app.post(
    "/api/tickets/send-email",
    upload.single("ticket"),
    async (req, res) => {
        try {
            const { bookingId } = req.body;

            if (!bookingId || !req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Booking ID and PDF ticket are required."
                });
            }

            // Validate PDF file signature
            if (
                req.file.mimetype !== "application/pdf" ||
                req.file.buffer.subarray(0, 5).toString() !== "%PDF-"
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid PDF file."
                });
            }

            // Confirm payment from MongoDB
            const booking = await Booking.findOne({
                bookingId,
                paymentStatus: "paid",
                ticketStatus: "valid"
            });

            if (!booking) {
                return res.status(403).json({
                    success: false,
                    message: "Verified paid booking not found."
                });
            }

            // Send PDF through Brevo
            const result = await sendTicketEmail(
                bookingId,
                req.file.buffer
            );

            if (!result.success) {
                return res.status(502).json(result);
            }

            return res.status(200).json(result);

        } catch (error) {
            console.error("Ticket Email Route Error:", error.message);

            return res.status(500).json({
                success: false,
                message: "Unable to send ticket email."
            });
        }
    }
);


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

// Create Cashfree Payment Order
app.post("/api/payments/create-order", async (req, res) => {
    try {
        const { bookingId } = req.body;

        if (!bookingId || typeof bookingId !== "string") {
            return res.status(400).json({
                success: false,
                message: "Valid booking ID is required."
            });
        }

        const booking = await Booking.findOne({ bookingId });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: "Booking not found."
            });
        }

        if (booking.paymentStatus !== "pending") {
            return res.status(400).json({
                success: false,
                message: "Booking is not awaiting payment."
            });
        }

        if (booking.cashfreeOrderId) {
            return res.status(409).json({
                success: false,
                message: "Payment order already exists for this booking."
            });
        }

        const orderId = `roddyx_${booking.bookingId.toLowerCase()}_${Date.now()}`;

        const orderRequest = {
            order_id: orderId,
            order_amount: booking.totalAmount,
            order_currency: "INR",
            customer_details: {
                customer_id: booking.bookingId,
                customer_name: booking.customerName,
                customer_email: booking.email,
                customer_phone: booking.phone
            },
             order_meta: {
    return_url: `http://localhost:5173/payment-result?order_id={order_id}`,
    notify_url: "https://guide-jittery-lushly.ngrok-free.dev/api/webhooks/cashfree"
}
        };

        const response = await cashfree.PGCreateOrder(orderRequest);



        booking.cashfreeOrderId = response.data.order_id;
        await booking.save();

        return res.status(201).json({
            success: true,
            paymentSessionId: response.data.payment_session_id,
            orderId: response.data.order_id
        });

    } catch (error) {
        console.error(
            "Cashfree Create Order Error:",
            error.response?.data || error.message
        );

        return res.status(500).json({
            success: false,
            message: "Unable to create payment order."
        });
    }
});


// Verify Cashfree Payment
app.post("/api/payments/verify", async (req, res) => {
    try {
        const { bookingId } = req.body;

        if (!bookingId || typeof bookingId !== "string") {
            return res.status(400).json({
                success: false,
                message: "Valid booking ID is required."
            });
        }

        const booking = await Booking.findOne({ bookingId });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: "Booking not found."
            });
        }

        if (!booking.cashfreeOrderId) {
            return res.status(400).json({
                success: false,
                message: "Payment order not found."
            });
        }

        const response = await cashfree.PGFetchOrder(
            booking.cashfreeOrderId
        );



const order = response.data;
const orderStatus = order.order_status;

// Verify order identity, amount and currency
if (
    order.order_id !== booking.cashfreeOrderId ||
    Number(order.order_amount) !== Number(booking.totalAmount) ||
    order.order_currency !== "INR"
) {
    return res.status(400).json({
        success: false,
        message: "Payment order details do not match."
    });
}

// Already paid: prevent unnecessary updates
if (
    booking.paymentStatus === "paid" &&
    booking.ticketStatus === "valid"
) {
    return res.status(200).json({
        success: true,
        message: "Payment was already verified.",
        paymentStatus: "paid",
        qrToken: booking.qrToken
    });
}

if (orderStatus === "PAID") {
    booking.paymentStatus = "paid";
    booking.ticketStatus = "valid";
    booking.paidAt = new Date();

    await booking.save();

    return res.status(200).json({
        success: true,
        message: "Payment verified successfully.",
        paymentStatus: "paid",
        qrToken: booking.qrToken
    });
}


if (orderStatus === "ACTIVE") {
    booking.paymentStatus = "pending";
    booking.ticketStatus = "pending";
} else if (
    orderStatus === "EXPIRED" ||
    orderStatus === "TERMINATED"
) {
    booking.paymentStatus = "failed";
    booking.ticketStatus = "pending";
}

await booking.save();

return res.status(200).json({
    success: true,
    message: "Payment is not completed.",
    paymentStatus: booking.paymentStatus
});



    } catch (error) {
        console.error(
            "Payment Verification Error:",
            error.response?.data || error.message
        );

        return res.status(500).json({
            success: false,
            message: "Unable to verify payment."
        });
    }
});



// Cashfree Webhook
app.post("/api/webhooks/cashfree", async (req, res) => {
    try {
        const signature = req.headers["x-webhook-signature"];
        const timestamp = req.headers["x-webhook-timestamp"];
        const rawBody = req.body.toString("utf8");

        if (!signature || !timestamp || !rawBody) {
            return res.status(400).json({
                success: false,
                message: "Missing webhook signature or body."
            });
        }

        // Verify Cashfree webhook signature
        const webhookEvent = cashfree.PGVerifyWebhookSignature(
            signature,
            rawBody,
            timestamp
        );

        const event = webhookEvent.object;

        if (event.type !== "PAYMENT_SUCCESS_WEBHOOK") {
            return res.status(200).json({
                success: true,
                message: "Webhook event received."
            });
        }

        const paymentData = event.data;
        const orderId = paymentData.order.order_id;
        const paymentStatus = paymentData.payment.payment_status;

        if (paymentStatus !== "SUCCESS") {
            return res.status(200).json({
                success: true,
                message: "Payment is not successful."
            });
        }

        const booking = await Booking.findOne({
            cashfreeOrderId: orderId
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: "Booking not found."
            });
        }

        // Verify payment amount and currency
const paidAmount = Number(paymentData.payment.payment_amount);
const paidCurrency = paymentData.order.order_currency;

if (
    !Number.isFinite(paidAmount) ||
    paidAmount !== Number(booking.totalAmount) ||
    paidCurrency !== "INR"
) {
    console.error("Webhook payment details mismatch:", orderId);

    return res.status(400).json({
        success: false,
        message: "Payment amount or currency mismatch."
    });
}

        // Do not process an already paid booking again
        if (booking.paymentStatus === "paid") {
            return res.status(200).json({
                success: true,
                message: "Payment already processed."
            });
        }

        booking.paymentStatus = "paid";
        booking.ticketStatus = "valid";
        booking.paidAt = new Date();

        await booking.save();

        return res.status(200).json({
            success: true,
            message: "Payment webhook processed."
        });

    } catch (error) {
        console.error(
            "Cashfree Webhook Error:",
            error.response?.data || error.message
        );

        return res.status(400).json({
            success: false,
            message: "Webhook verification failed."
        });
    }
});



// Get paid booking ticket details
app.get("/api/tickets/:bookingId", async (req, res) => {
    try {
        const { bookingId } = req.params;

        if (!bookingId) {
            return res.status(400).json({
                success: false,
                message: "Booking ID is required."
            });
        }

        const booking = await Booking.findOne({ bookingId });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: "Booking not found."
            });
        }

        if (
            booking.paymentStatus !== "paid" ||
            booking.ticketStatus !== "valid"
        ) {
            return res.status(403).json({
                success: false,
                message: "Ticket is not available. Payment is not verified."
            });
        }

        return res.status(200).json({
            success: true,
            ticket: {
                bookingId: booking.bookingId,
                customerName: booking.customerName,
                ticketCategory: booking.ticketCategory,
                quantity: booking.quantity,
                attendeeCount: booking.attendeeCount,
                totalAmount: booking.totalAmount,
                paidAt: booking.paidAt,
                qrToken: booking.qrToken,
                ticketStatus: booking.ticketStatus
            }
        });

    } catch (error) {
        console.error("Ticket Fetch Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch ticket."
        });
    }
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
