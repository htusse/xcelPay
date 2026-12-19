# XcelPay Invoice

A modern, professional invoice management system built with React and Material-UI. Create, manage, and export professional invoices with ease.

**Live app:** https://xcelpay-nbb3.onrender.com


## Features

- Dashboard with outstanding, overdue and received-this-month totals, recent invoices and a "Needs attention" list
- Invoice list with search, Draft / Sent / Paid / Overdue filters, sortable columns on desktop (cards on mobile) and CSV export
- Create and edit invoices in four steps: client, items, terms, review
- Discounts (percentage or amount, before VAT), custom due dates and payment terms
- Part-payments: record each payment received; the balance shows on screen, in reminders and on the PDF
- Duplicate any invoice or quote, and repeating invoices (weekly, monthly, every 3 months or yearly) that create drafts for you to check and send
- Quotes with their own numbering and valid-until date: mark them accepted or declined, and turn an accepted quote into an invoice in one click
- Reports by period: invoiced, received, VAT, discounts, outstanding and overdue, by month and by client, with CSV export
- Your own payment link (PayFast, Yoco, SnapScan or your bank) on invoices and in emails
- Saved clients with their own page, invoices, quotes and totals
- Rand (ZAR) by default, with a currency setting; VAT is optional and off unless your company is VAT registered
- A4 PDF invoices and quotes, plus send, reminder and receipt emails prepared in your own email app
- Works on phones (bottom tabs) and desktop (sidebar); can be installed as an app and opens without an internet connection
- Data is saved in the browser (local storage), with backup and restore in Settings; invoices from the previous version are imported automatically

## Getting Started

### Prerequisites

- Node.js (v14 or higher)
- npm or yarn

### Installation

1. Clone the repository:
```bash
git clone https://github.com/htusse/xcelPay.git
cd xcel-pay
```

2. Install dependencies:
```bash
npm install
# or
yarn install
```

3. Start the development server:
```bash
npm start
# or
yarn start
```

The application will be available at `http://localhost:3000`.

## Usage

1. Open **Settings** and add your company details, banking details and currency. Switch on "My company is VAT registered" only if you are.
2. Add a client from **Clients**, or while creating an invoice.
3. Press **New invoice** and follow the four steps. Save as a draft or save and send.
4. "Send" opens your email app with the message filled in. Download the PDF from the same screen and attach it, because a browser can't attach files to an email by itself.
5. Mark invoices as paid when the money arrives. Sent invoices become overdue automatically after their due date.

## Project Structure

```
src/
├── components/     Layout (sidebar, bottom tabs), shared UI, dialogs, invoice list, A4 PDF
├── lib/            store.js (state, local storage, migration), invoice.js (totals, status, validation), format.js
├── pages/          Dashboard, Invoices, InvoiceEditor, InvoiceView, Clients, ClientDetail, Settings
├── theme.js        Design tokens from the "XcelPay Redesign" Figma file
└── App.js          Routes
```

## Technologies Used

- React 19
- MUI 7
- React Router 7
- date-fns
- react-to-pdf
- Inter and Bricolage Grotesque (via Fontsource)

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- Material-UI for the component library
- React team for the amazing framework
- All contributors who have helped shape this project

## Support

If you encounter any issues or have questions, please [open an issue](https://github.com/htusse/xcel-pay/issues) in the GitHub repository.

## Roadmap

- [ ] Add user authentication
- [ ] Implement cloud storage
- [ ] Send emails with the PDF attached (needs a mail service)
- [ ] Create invoice templates
- [ ] Add payment integration
- [ ] Implement invoice analytics
- [ ] Add multi-language support
- [ ] Create mobile app version

## Contact

Herve Tusse - [@website](https://xcellencetech.co.za)

Project Link: [https://github.com/htusse/xcel-pay](https://github.com/htusse/xcel-pay)

## Deployment

The live app is a static site on Render, rebuilt automatically on every push to `main`.

- Build command: `npm ci && npm run build`
- Publish directory: `build`
- Environment variable: `PUBLIC_URL=/`
- Rewrite rule: `/*` to `/index.html` (so links to pages like `/invoices` load the app)
