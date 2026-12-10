const jobs = new Map([
  ["orders", {
    endpoint: "/api/internal/order-notifications/dispatch",
    secretName: "ORDER_NOTIFICATION_DISPATCH_SECRET",
  }],
  ["inquiries", {
    endpoint: "/api/internal/inquiries/dispatch",
    secretName: "INQUIRY_DISPATCH_SECRET",
  }],
]);

async function dispatch(name) {
  const job = jobs.get(name);
  if (!job) {
    console.error("Expected the orders or inquiries dispatcher.");
    return 2;
  }

  const secret = process.env[job.secretName];
  if (!secret || Buffer.byteLength(secret) < 32 || secret.startsWith("replace-with-")) {
    console.error(`${name}: ${job.secretName} is missing, too short, or a placeholder.`);
    return 2;
  }

  try {
    const response = await fetch(`http://127.0.0.1:3000${job.endpoint}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      redirect: "error",
      signal: AbortSignal.timeout(80_000),
    });
    if (response.status !== 204) {
      await response.body?.cancel();
      console.error(`${name}: dispatcher returned HTTP ${response.status}.`);
      return 1;
    }
  } catch (error) {
    const failure = error?.name === "TimeoutError" ? "timed out" : "could not complete";
    console.error(`${name}: the local dispatcher request ${failure}.`);
    return 1;
  }

  console.log(`${name}: dispatcher returned HTTP 204.`);
  return 0;
}

// The service feeds this script to `node --input-type=module - <name>`.
process.exitCode = await dispatch(process.argv[2]);
