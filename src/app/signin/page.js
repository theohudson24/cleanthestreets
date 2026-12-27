import Auth from "@/components/Auth";
export default async function SignIn({ searchParams }) {
  const params = await searchParams;
  return (
    <Auth
      registered={params.registered === "1"}
      destination={params.redirect || "/profile"}
    />
  );
}
