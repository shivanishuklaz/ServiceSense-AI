# ServiceSense AI
### Smarter Service. First-Time Fix.

## Project Overview

ServiceSense AI is an AI-assisted service management platform designed to connect customers with technicians for home repair and maintenance services. It simplifies service request creation, preliminary fault diagnosis, technician coordination, repair cost estimation, and service feedback.

The platform aims to improve transparency, reduce unnecessary repair costs, and support first-time issue resolution.

## Live Demo

https://service-sense-ai.vercel.app/

## GitHub Repository

https://github.com/shivanishuklaz/ServiceSense-AI

## User Roles

The application supports three user roles:

- **Admin:** Manages service requests, monitors platform activity, and approves or rejects technician registrations.
- **Customer:** Registers, logs in, creates repair requests, views request status, makes simulated payments, and submits feedback.
- **Technician:** Registers for approval, views available requests, accepts or declines jobs, updates job progress, and completes services.

## Key Features

- Role-based authentication and access control.
- Customer registration and login.
- Technician registration with Admin approval.
- Admin-only account access.
- Service request creation with address and issue description.
- Multiple service categories:
  - AC Repair
  - Refrigerator Repair
  - Washing Machine Repair
  - Plumbing
  - Electrical Repair
- Optional AI-assisted preliminary diagnosis using Google Gemini.
- Optional image upload for diagnosis.
- Diagnosis fallback when AI is unavailable.
- Location search and map preview using OpenStreetMap and Nominatim.
- Google Maps directions.
- Estimated repair cost calculation.
- Technician job acceptance and decline functionality.
- Job progress tracking and completion.
- Simulated payment options for academic demonstration.
- Customer ratings and feedback after service completion.

## Technology Stack

| Technology | Purpose |
|---|---|
| Next.js | Application framework |
| React | User interface |
| TypeScript | Application development |
| Tailwind CSS | Styling |
| Supabase | Backend and database |
| PostgreSQL | Database management |
| Supabase Auth | Authentication |
| Google Gemini API | AI-assisted diagnosis |
| OpenStreetMap | Map integration |
| Nominatim | Location search and geocoding |
| Vercel | Application deployment |
| Git and GitHub | Version control |

## Application Workflow

1. Customers register or log in.
2. Customers create repair requests by selecting a service category and entering the issue description and address.
3. Optional AI diagnosis provides preliminary information about possible faults and repair requirements.
4. Admin monitors requests and approves technician registrations.
5. Technicians view available requests and accept or decline jobs.
6. Accepted jobs are tracked through their service lifecycle.
7. Technicians complete the repair and update the job status.
8. Customers can make simulated payments and submit ratings and feedback.

## Database

The application uses Supabase PostgreSQL to manage user information, service requests, diagnosis details, job status, payment information, and customer feedback.

## Local Setup

### Prerequisites

- Node.js
- npm
- Supabase project credentials
- Google Gemini API key (for AI diagnosis)

### Installation

Clone the repository:

```bash
git clone https://github.com/shivanishuklaz/ServiceSense-AI.git
```

Navigate to the project directory:

```bash
cd ServiceSense-AI
```

Install dependencies:

```bash
npm install
```

Configure the required environment variables for Supabase and Gemini in a local `.env.local` file. Do not commit API keys or secret credentials to GitHub.

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Limitations

- AI diagnosis provides preliminary suggestions and should not replace professional technician inspection.
- Repair cost estimates are indicative and may vary depending on actual parts and labour.
- Payments are simulated for academic demonstration and do not process real financial transactions.
- The application uses the Gemini API and does not contain a separately trained machine learning model or training dataset.

## Deployment

The application is deployed on Vercel:

https://service-sense-ai.vercel.app/

---

**Project:** ServiceSense AI  
**Tagline:** Smarter Service. First-Time Fix.