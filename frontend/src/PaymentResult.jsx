
import { useEffect, useState, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

const API_URL = "http://localhost:5000";

function PaymentResult() {
  const [status, setStatus] = useState("Verifying payment...");
  const [ticket, setTicket] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const ticketRef = useRef(null);
  const emailAttemptedRef = useRef(false);

  useEffect(() => {
    let isMounted = true;

    const loadTicket = async () => {
      try {
        const bookingId = sessionStorage.getItem(
          "roddyx_pending_booking_id"
        );

        if (!bookingId) {
          if (isMounted) {
            setStatus("Booking details not found.");
          }
          return;
        }

        // Step 1: Verify payment
        const verifyResponse = await fetch(
          `${API_URL}/api/payments/verify`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({ bookingId })
          }
        );

        const verifyData = await verifyResponse.json();

        if (!verifyResponse.ok) {
          throw new Error(
            verifyData.message || "Payment verification failed."
          );
        }

        if (verifyData.paymentStatus !== "paid") {
          if (isMounted) {
            setStatus(
              "Payment is not completed yet. Please contact support."
            );
          }
          return;
        }

        // Step 2: Fetch ticket details
        const ticketResponse = await fetch(
          `${API_URL}/api/tickets/${encodeURIComponent(bookingId)}`
        );

        const ticketData = await ticketResponse.json();

        if (!ticketResponse.ok || !ticketData.success) {
          throw new Error(
            ticketData.message || "Unable to load ticket."
          );
        }

        if (isMounted) {
          setTicket(ticketData.ticket);
          setStatus("Payment Successful! Your booking is confirmed.");
        }

      } catch (error) {
        console.error("Ticket Error:", error);

        if (isMounted) {
          setStatus(
            error.message || "Unable to load ticket. Please try again."
          );
        }
      }
    };

    loadTicket();

    return () => {
      isMounted = false;
    };
  }, []);


  // Automatically email ticket PDF after payment verification
  useEffect(() => {
    if (!ticket || emailAttemptedRef.current) return;

    emailAttemptedRef.current = true;

    const sendTicketEmail = async () => {
      try {
        // Generate the same PDF used for customer download
        const pdfBlob = await generateTicketPDF();

        const formData = new FormData();

        formData.append("bookingId", ticket.bookingId);
        formData.append(
          "ticket",
          pdfBlob,
          `RODDYX-Ticket-${ticket.bookingId}.pdf`
        );

        const response = await fetch(
          `${API_URL}/api/tickets/send-email`,
          {
            method: "POST",
            body: formData
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Ticket email could not be sent."
          );
        }

        console.log("Ticket email sent successfully!");

      } catch (error) {
        console.error("Ticket Email Error:", error);
        emailAttemptedRef.current = false;
      }
    };

    sendTicketEmail();
  }, [ticket]);


  // Download ticket as PDF

  // Generate the existing ticket design as a PDF Blob
  const generateTicketPDF = async () => {
    if (!ticketRef.current || !ticket) {
      throw new Error("Ticket is not ready.");
    }

    const canvas = await html2canvas(ticketRef.current, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true
    });

    const imageData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "mm", "a4");

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const imageWidth = pageWidth - 30;
    const imageHeight =
      (canvas.height * imageWidth) / canvas.width;

    const finalWidth = imageHeight > pageHeight - 30
      ? ((pageHeight - 30) * canvas.width) / canvas.height
      : imageWidth;

    const finalHeight =
      (canvas.height * finalWidth) / canvas.width;

    pdf.addImage(
      imageData,
      "PNG",
      (pageWidth - finalWidth) / 2,
      15,
      finalWidth,
      finalHeight
    );

    return pdf.output("blob");
  };

  // Download ticket PDF
  const downloadPDF = async () => {
    try {
      setDownloading(true);

      const pdfBlob = await generateTicketPDF();

      const pdfUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");

      link.href = pdfUrl;
      link.download = `RODDYX-Ticket-${ticket.bookingId}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(pdfUrl);

    } catch (error) {
      console.error("PDF Download Error:", error);
      alert("Unable to download ticket. Please try again.");
    } finally {
      setDownloading(false);
    }
  };





  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f1f2f6",
        padding: "40px 16px",
        textAlign: "center",
        fontFamily: "Arial, sans-serif"
      }}
    >
      <h1 style={{ color: "#111827", fontSize: "38px", margin: 0 }}>
        RODDYX
      </h1>

      <h2 style={{ color: "#16a34a", marginTop: "8px" }}>
        Payment Status
      </h2>

      <p style={{ color: "#374151" }}>{status}</p>

      {ticket && (
        <>
          <div
            ref={ticketRef}
            style={{
              maxWidth: "440px",
              margin: "30px auto",
              background: "#ffffff",
              borderRadius: "18px",
              padding: "30px",
              boxShadow: "0 8px 30px rgba(0,0,0,0.10)",
              color: "#111827",
              border: "1px solid #e5e7eb"
            }}
          >
            <div
              style={{
                background: "#111827",
                color: "#ffffff",
                padding: "18px",
                borderRadius: "12px",
                marginBottom: "22px"
              }}
            >
              <h2 style={{ margin: 0, fontSize: "27px" }}>
                RODDYX
              </h2>

              <p
                style={{
                  margin: "7px 0 0",
                  color: "#d1d5db",
                  fontSize: "13px",
                  letterSpacing: "2px"
                }}
              >
                YOUR DIGITAL CONCERT TICKET
              </p>
            </div>

            <div
              style={{
                color: "#16a34a",
                fontWeight: "bold",
                fontSize: "15px",
                marginBottom: "15px"
              }}
            >
              ✓ PAYMENT SUCCESSFUL
            </div>

            <div
              style={{
                display: "inline-block",
                padding: "14px",
                border: "1px solid #e5e7eb",
                borderRadius: "12px",
                background: "#ffffff"
              }}
            >
              <QRCodeSVG
                value={ticket.qrToken}
                size={190}
                level="H"
                includeMargin={true}
              />
            </div>

            <p
              style={{
                color: "#4b5563",
                fontSize: "13px",
                marginTop: "15px"
              }}
            >
              Show this QR code at the event entrance.
            </p>

            <hr
              style={{
                margin: "22px 0",
                border: "none",
                borderTop: "1px dashed #9ca3af"
              }}
            />

            <div
              style={{
                textAlign: "left",
                lineHeight: "2.2",
                fontSize: "14px",
                color: "#374151"
              }}
            >
              <p><strong>Booking ID:</strong> {ticket.bookingId}</p>
              <p><strong>Name:</strong> {ticket.customerName}</p>
              <p><strong>Category:</strong> {ticket.ticketCategory}</p>
              <p><strong>Quantity:</strong> {ticket.quantity}</p>
              <p><strong>Attendees:</strong> {ticket.attendeeCount}</p>
              <p>
                <strong>Total Paid:</strong> ₹{ticket.totalAmount}
              </p>

              <p>
                <strong>Status:</strong>{" "}
                <span
                  style={{
                    color: "#16a34a",
                    fontWeight: "bold",
                    textTransform: "uppercase"
                  }}
                >
                  {ticket.ticketStatus}
                </span>
              </p>
            </div>

            <div
              style={{
                background: "#f3f4f6",
                borderRadius: "8px",
                padding: "12px",
                marginTop: "20px",
                fontSize: "12px",
                color: "#4b5563"
              }}
            >
              Keep your QR code safe. It is unique to this booking.
            </div>

            <p
              style={{
                color: "#9ca3af",
                fontSize: "11px",
                marginTop: "18px"
              }}
            >
              RODDYX | DIGITAL EVENT TICKET
            </p>
          </div>

          <button
            onClick={downloadPDF}
            disabled={downloading}
            style={{
              background: "#111827",
              color: "#ffffff",
              padding: "14px 28px",
              border: "none",
              borderRadius: "9px",
              fontSize: "15px",
              fontWeight: "bold",
              cursor: downloading ? "not-allowed" : "pointer",
              opacity: downloading ? 0.7 : 1
            }}
          >
            {downloading ? "Preparing PDF..." : "⬇ Download Ticket PDF"}
          </button>
        </>
      )}
    </div>
  );
}

export default PaymentResult;
