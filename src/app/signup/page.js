import Auth from "@/components/Auth";
export default async function SignIn({ searchParams }) {
  return (
    <Auth signup destination={(await searchParams).redirect || "/profile"} />
  );
}
