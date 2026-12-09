export const metadata = { title: "Żelazny Dziennik" };
export default function RootLayout({ children }) {
  return (
    <html lang="pl">
      <body>{children}</body>
    </html>
  );
}
