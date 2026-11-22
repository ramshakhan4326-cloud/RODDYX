

import { useState } from "react";

import "./App.css";

import logo from "./assets/logo.png";

import { useState } from "react";
import { v4 as uuidv4 } from "uuid";



function App() {

   const [page, setPage] = useState("home");

   const [showCustomerForm, setShowCustomerForm] = useState(false);
   const [isSubmitting, setIsSubmitting] = useState(false);
   const [bookingSaved, setBookingSaved] = useState(false);



   const [ticketCategory, setTicketCategory] = useState("men");

   const [quantity, setQuantity] = useState(1);



   const [customer, setCustomer] = useState({

      name: "",

      email: "",

      phone: ""

   });



   const [errors, setErrors] = useState({});



   const ticketPrices = {

      men: 1500,

      women: 1000,

      couple: 2000

   };



   const ticketPrice = ticketPrices[ticketCategory];

   const total = ticketPrice * quantity;

   const attendeeCount =

      ticketCategory === "couple" ? quantity * 2 : quantity;



   const categoryNames = {

      men: "Men",

      women: "Women",

      couple: "Couple"

   };



   const openBooking = () => {

      setPage("booking");

      setShowCustomerForm(false);

      setTicketCategory("men");

      setQuantity(1);

      setErrors({});

   };



   const backToHome = () => {

      setPage("home");

      setShowCustomerForm(false);

      setErrors({});

   };



   const validateForm = () => {

      const newErrors = {};



      const nameRegex = /^[\p{L}]+(?:[ '\u2019-][\p{L}]+)*$/u;

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

      const phoneRegex = /^[6-9]\d{9}$/;



      if (!customer.name.trim()) {

         newErrors.name = "Please enter your full name.";

      } else if (!nameRegex.test(customer.name.trim())) {

         newErrors.name = "Please enter a valid name.";

      }



      if (!customer.email.trim()) {

         newErrors.email = "Email address is required.";

      } else if (!emailRegex.test(customer.email.trim())) {

         newErrors.email = "Please enter a valid email address.";

      }



      if (!customer.phone) {

         newErrors.phone = "Phone number is required.";

      } else if (!phoneRegex.test(customer.phone)) {

         newErrors.phone = "Enter a valid 10-digit Indian mobile number.";

      }



      setErrors(newErrors);

      return Object.keys(newErrors).length === 0;

   };



   const handleChange = (field, value) => {

      if (field === "phone") {

         value = value.replace(/\D/g, "").slice(0, 10);

      }



      setCustomer((prev) => ({

         ...prev,

         [field]: value

      }));



      setErrors((prev) => ({

         ...prev,

         [field]: ""

      }));

   };



 

const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSubmitting || bookingSaved) return;

    if (!validateForm()) return;

    setIsSubmitting(true);

    try {
        // Reuse the same key if this booking request is retried
        const idempotencyKey =
            sessionStorage.getItem("roddyx_pending_booking_key") ||
            uuidv4();

        sessionStorage.setItem(
            "roddyx_pending_booking_key",
            idempotencyKey
        );

        const response = await fetch(
            "https://roddyx-backend.onrender.com/api/bookings",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Idempotency-Key": idempotencyKey
                },
                body: JSON.stringify({
                    customerName: customer.name.trim(),
                    email: customer.email.trim(),
                    phone: customer.phone,
                    ticketCategory,
                    quantity
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Booking failed.");
        }

        const booking = data.booking;

        setBookingSaved(true);

        // Clear the key after successful booking
        sessionStorage.removeItem("roddyx_pending_booking_key");

        alert(
            `Booking saved successfully!\n\n` +
            `Booking ID: ${booking.bookingId}\n` +
            `Category: ${categoryNames[booking.ticketCategory]}\n` +
            `Quantity: ${booking.quantity}\n` +
            `Total persons: ${booking.attendeeCount}\n` +
            `Total amount: ₹${Number(booking.totalAmount).toLocaleString("en-IN")}\n` +
            `Payment status: ${booking.paymentStatus}`
        );

    } catch (error) {
        alert("Booking error: " + error.message);

    } finally {
        setIsSubmitting(false);
    }
};








  return (

      <div className="app">



         {page === "home" && (

            <>

               <nav className="navbar">

                  <img src={logo} alt="RODDYX Logo" className="brand-logo" />

                  <a href="#event">EVENTS</a>

               </nav>



               <main className="event-container" id="event">



                  <div className="event-poster">

                     <div className="poster-content">

                        <p className="poster-tag">RODDYX PRESENTS</p>



                        <h2>

                           THE<br />

                           MUSIC<br />

                           <span>NIGHT</span>

                        </h2>



                        <p className="poster-subtitle">

                           AN UNFORGETTABLE EXPERIENCE

                        </p>

                     </div>



                     <div className="poster-bottom">

                        LIVE MUSIC • LIVE ENERGY

                     </div>

                  </div>



                  <section className="event-info">

                     <p className="category">FEATURED EVENT</p>

                     <h2>Live Music Night</h2>



                     <p className="description">

                        Experience an unforgettable evening filled with music,

                        energy and amazing performances.

                     </p>



                     <div className="details">

                        <p>📅 &nbsp; Saturday, 21 November 2026</p>

                        <p>🕗 &nbsp; 7:00 PM onwards</p>

                        <p>📍 &nbsp; Ranchi, Jharkhand</p>

                     </div>



                     <div className="tags">

                        <span>Live Music</span>

                        <span>Concert</span>

                        <span>Entertainment</span>

                     </div>



                     <div className="booking-bar">

                        <div>

                           <small>Starting from</small>

                           <h2>₹1,000</h2>

                        </div>



                        <button onClick={openBooking}>

                           GET TICKETS →

                        </button>

                     </div>

                  </section>

               </main>



               <footer>

                  <img src={logo} alt="RODDYX Logo" className="footer-logo" />

                  <p>YOUR NIGHT. YOUR EXPERIENCE.</p>

                  <small>© 2026 RODDYX. All rights reserved.</small>

               </footer>

            </>

         )}



         {page === "booking" && (

            <main className="booking-page">



               <nav className="booking-navbar">

                  <img src={logo} alt="RODDYX Logo" className="brand-logo" />

                  <button className="back-home-btn" onClick={backToHome}>

                     ← BACK TO EVENT

                  </button>

               </nav>



               <div className="booking-content">



                  {!showCustomerForm ? (

                     <>

                        <div className="booking-heading">

                           <p className="category">RODDYX TICKETS</p>

                           <h1>Choose Your Experience</h1>

                           <p>Select your ticket category for Live Music Night.</p>

                        </div>



                        <section className="ticket-selection">

                           <p className="section-label">SELECT TICKET CATEGORY</p>



                           {[

                              {

                                 id: "men",

                                 name: "MEN",

                                 price: 1500,

                                 description: "Single entry · 1 person"

                              },

                              {

                                 id: "women",

                                 name: "WOMEN",

                                 price: 1000,

                                 description: "Single entry · 1 person"

                              },

                              {

                                 id: "couple",

                                 name: "COUPLE",

                                 price: 2000,

                                 description: "Entry for 2 persons"

                              }

                           ].map((ticket) => (

                              <button

                                 type="button"

                                 key={ticket.id}

                                 className={`ticket-option ${

                                    ticketCategory === ticket.id ? "active" : ""

                                 }`}

                                 onClick={() => {

                                    setTicketCategory(ticket.id);

                                    setQuantity(1);

                                 }}

                              >

                                 <span className="ticket-option-info">

                                    <strong>{ticket.name}</strong>

                                    <small>{ticket.description}</small>

                                 </span>



                                 <span className="ticket-option-price">

                                    ₹{ticket.price.toLocaleString("en-IN")}

                                 </span>



                                 <span className="selection-indicator">

                                    {ticketCategory === ticket.id ? "✓" : ""}

                                 </span>

                              </button>

                           ))}

                        </section>



                        <section className="offer-box">

                           <div className="offer-top">

                              <span className="offer-percent">50%</span>

                              <div>

                                 <p className="offer-kicker">EXCLUSIVE EVENT OFFER</p>

                                 <h2>OFF ON FOOD & BEVERAGES</h2>

                              </div>

                           </div>



                           <p>

                              Get a discount coupon worth 50% of your ticket price

                              on Food & Beverages at the event.

                           </p>



                           <small>

                              Collect your coupon at the event venue.

                              Terms and conditions apply.

                           </small>

                        </section>



                        <section className="quantity-section">

                           <div>

                              <h3>Ticket Quantity</h3>

                              <p>

                                 ₹{ticketPrice.toLocaleString("en-IN")} per ticket

                              </p>

                           </div>



                           <div className="quantity">

                              <button

                                 type="button"

                                 disabled={quantity <= 1}

                                 onClick={() =>

                                    setQuantity((q) => Math.max(1, q - 1))

                                 }

                              >

                                 −

                              </button>



                              <strong>{quantity}</strong>



                              <button

                                 type="button"

                                 disabled={quantity >= 10}

                                 onClick={() =>

                                    setQuantity((q) => Math.min(10, q + 1))

                                 }

                              >

                                 +

                              </button>

                           </div>

                        </section>



                        <section className="booking-summary">

                           <div>

                              <span>

                                 {categoryNames[ticketCategory]} · {quantity} ticket(s)

                              </span>

                              <small>

                                 Entry for {attendeeCount}{" "}

                                 {attendeeCount === 1 ? "person" : "persons"}

                              </small>

                           </div>



                           <div className="summary-price">

                              <small>TOTAL AMOUNT</small>

                              <strong>₹{total.toLocaleString("en-IN")}</strong>

                           </div>

                        </section>



                        <button

                           className="continue-btn"

                           onClick={() => setShowCustomerForm(true)}

                        >

                           CONTINUE TO CUSTOMER DETAILS →

                        </button>

                     </>

                  ) : (

                     <>

                        <div className="booking-heading">

                           <p className="category">FINAL STEP BEFORE PAYMENT</p>

                           <h1>Customer Details</h1>

                           <p>Enter your details to continue your booking.</p>

                        </div>



                        <div className="selected-summary">

                           <div>

                              <small>YOUR SELECTION</small>

                              <h3>{categoryNames[ticketCategory]} Ticket × {quantity}</h3>

                              <p>Entry for {attendeeCount} persons</p>

                           </div>



                           <strong>₹{total.toLocaleString("en-IN")}</strong>

                        </div>



                        <form

                           className="customer-form"

                           onSubmit={handleSubmit}

                           noValidate

                        >

                           <label>Full Name</label>

                           <input

                              type="text"

                              placeholder="Enter your full name"

                              value={customer.name}

                              onChange={(e) => handleChange("name", e.target.value)}

                              className={errors.name ? "input-error" : ""}

                              autoComplete="name"

                           />

                           {errors.name && (

                              <small className="error-message">{errors.name}</small>

                           )}



                           <label>Email Address</label>

                           <input

                              type="email"

                              placeholder="Enter your email address"

                              value={customer.email}

                              onChange={(e) => handleChange("email", e.target.value)}

                              className={errors.email ? "input-error" : ""}

                              autoComplete="email"

                           />

                           {errors.email && (

                              <small className="error-message">{errors.email}</small>

                           )}



                           <label>Phone Number</label>

                           <input

                              type="tel"

                              placeholder="10-digit mobile number"

                              value={customer.phone}

                              onChange={(e) => handleChange("phone", e.target.value)}

                              className={errors.phone ? "input-error" : ""}

                              autoComplete="tel"

                              inputMode="numeric"

                              maxLength={10}

                           />

                           {errors.phone && (

                              <small className="error-message">{errors.phone}</small>

                           )}



                           <div className="booking-summary">

                              <span>Total Payable</span>

                              <strong>₹{total.toLocaleString("en-IN")}</strong>

                           </div>



                           <button
  type="submit"
  className="continue-btn"
  disabled={isSubmitting || bookingSaved}
>
  {isSubmitting
    ? "PROCESSING..."
    : bookingSaved
      ? "BOOKING SUBMITTED ✓"
      : "PROCEED TO PAYMENT →"}
</button>



                           <button

                              type="button"

                              className="back-btn"

                              onClick={() => {

                                 setShowCustomerForm(false);

                                 setErrors({});

                              }}

                           >

                              ← BACK TO TICKETS

                           </button>

                        </form>

                     </>

                  )}



               </div>



               <footer className="booking-footer">

                  <small>© 2026 RODDYX. All rights reserved.</small>

               </footer>



            </main>

         )}

      </div>

   );

}



export default App;
