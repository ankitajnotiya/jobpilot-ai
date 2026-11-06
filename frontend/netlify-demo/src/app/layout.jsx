import "./globals.css";

export const metadata = {
  title: "Lakshya — Job Search Demo",
  description: "Explore a sample Lakshya job search workspace using demo data.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
