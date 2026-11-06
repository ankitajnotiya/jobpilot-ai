import mockData from "../data/mockData.json";

const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL;

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function getApiData(resource, endpoint = `/${resource}`) {
  if (DEMO_MODE) {
    await wait(300);

    if (!Object.prototype.hasOwnProperty.call(mockData, resource)) {
      throw new Error(`No demo data is available for "${resource}".`);
    }

    return mockData[resource];
  }

  if (!BACKEND_URL) {
    throw new Error("NEXT_PUBLIC_BACKEND_URL is required when demo mode is off.");
  }

  const response = await fetch(`${BACKEND_URL.replace(/\/$/, "")}${endpoint}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Request failed (${response.status}).`);
  }

  return response.json();
}

export const isDemoMode = DEMO_MODE;
