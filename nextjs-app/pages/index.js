import { getSecret } from "../lib/vault";

export async function getServerSideProps() {
  const secret = await getSecret("secret/data/myapp");

  return {
    props: {
      secret: secret?.data || null,
    },
  };
}

export default function Home({ secret }) {
  return (
    <div>
      <h1>Vault Secret:</h1>
      <pre>{JSON.stringify(secret, null, 2)}</pre>
    </div>
  );
}