import Link from "next/link";

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center px-6 text-center"
    >
      <p className="text-primary text-sm font-semibold">404</p>
      <h1 className="mt-2 text-3xl font-semibold">Page not found</h1>
      <p className="text-secondary mt-3">
        The page you’re looking for doesn’t exist or has moved.
      </p>
      <Link href="/" className="text-primary mt-6 font-medium hover:underline">
        Go to your workspace
      </Link>
    </main>
  );
}
