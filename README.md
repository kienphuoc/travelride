# TravelRide

A full-stack car rental application for customers and staff. Customers can check availability, review a contract and pay a booking deposit. Staff can handle pickup, returns, repairs and parts inventory.

**[Download the complete project (.zip)](https://github.com/kienphuoc/travelride/raw/refs/heads/main/project-source.zip)** · [Browse the database schema](schema.sql)

The files displayed here are selected code samples for review. To run the project, extract the linked ZIP into an empty folder. It contains the complete directory structure, database scripts and setup instructions.

**Graduation project · Saigon Technology University · October 2026 – Present**

**Stack** · React, Vite, Node.js, Express, MySQL, VNPay Sandbox, Gemini API

![Search cars by rental period and filters in TravelRide](vehicle-search.png)

## How a rental works

1. The customer chooses pickup and return dates and selects an available car. The server checks availability again before it creates the booking.
2. The customer reviews the contract and pays 30% of the rental price through VNPay Sandbox. The backend verifies the payment response before recording the deposit.
3. At pickup, staff collect the remaining 70% of the rental charge and record the security arrangement separately.
4. At return, the system calculates late fees and records damage. If repairs cost more than the security deposit, the system emails an itemized invoice and tracks the outstanding balance.

## Preventing double bookings

Two customers can see the same car in search results before either confirms a reservation. The booking service locks the vehicle row with `SELECT ... FOR UPDATE` inside a MySQL transaction and checks for overlapping rentals before inserting an order. An overlapping request receives `HTTP 409 Conflict`.

![Booking sequence showing the transaction and overlap check, in Vietnamese](booking-sequence.png)

## Staff tools and vehicle search

- JWT authentication and role-based permissions cover seven staff groups. Customers can access their own booking records.
- Maintenance staff can create separate work orders for scheduled service and damage. The car stays unavailable while a work order is open.
- The Gemini assistant calls backend functions for current vehicle availability and cost estimates. A newly reserved car drops out of subsequent suggestions.

![Spare parts inventory and stock levels](parts-inventory.png)

## Selected test results

The graduation report records 28 passing scenarios in a local environment. These examples come from the report.

| Scenario | Observed result |
| --- | --- |
| Overlapping booking | The API rejected the second request with HTTP 409. |
| Two requests each withdraw 4 parts from a stock of 5 | One request succeeded, one was rejected and 1 part remained. |
| Rental returned 3 hours late | The system charged VND 300,000 under the test contract. |
| Rental returned 6 hours late | The system applied the contract’s daily rate of VND 950,000. |
| A recommended car is booked | The next search excluded the reserved car. |

The project uses VNPay Sandbox for payment demonstrations. The interface and diagrams are in Vietnamese.

## Source guide

- [Booking controller](bookingController.js) — availability checks and order creation
- [Vehicle advisor](aiAdvisorService.js) — model calls and inventory lookup
- [Operations controller](operationsController.js) — handovers, returns, repairs and inventory
- [React booking page](BookingJourneyPage.jsx) — customer flow
- [Booking integration tests](bookingController.integration.test.js) — test source, separate from the scenarios in the project report

## Local setup

Run these steps inside the extracted project directory.

Use Node.js 22.12+ and MySQL 8. Install dependencies with `npm ci` in the extracted project root (Nodemailer), then separately in `backend` and `frontend`.

1. Create an empty `db_thuexe` database. Import [database/schema.sql](schema.sql) for the original 37 tables. Only the structure is included.
2. Copy `backend/.env.example` to `backend/.env`. Configure your own local database connection and set a private `JWT_SECRET`. Configure mail, Gemini and VNPay Sandbox only for the features you intend to demonstrate.
3. From `backend`, run the migrations below on your local database, then start Express.

```sh
node scripts/migrateLicenseVerification.js
node scripts/migrateBookingSchema.js
node scripts/migrateReturnSettlementSchema.js
node scripts/migrateInventoryMaintenanceSchema.js
node scripts/migrateReviewSchema.js
npm start
```

4. In a second terminal, run `npm run dev` from `frontend`. The default API is `http://localhost:5000`. The VNPay Sandbox return path is `/payment/vnpay-return` on the Vite host.
5. Populate development roles, branch, vehicle and staff records with synthetic data before demonstrating booking. Private records and operational credentials are excluded. The bank QR tab is disabled by default.

The screenshots show a populated development instance. A fresh installation starts without that dataset. Some integration tests expect records in a dedicated test database.
