export default async function handler(req, res) {
  // 设置 CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    let accessToken = process.env.BAIDU_ACCESS_TOKEN;
    const siteId = process.env.BAIDU_SITE_ID;
    const refreshToken = process.env.BAIDU_REFRESH_TOKEN;
    const clientId = process.env.BAIDU_CLIENT_ID;
    const clientSecret = process.env.BAIDU_CLIENT_SECRET;

    if (!accessToken || !siteId) {
      return res
        .status(500)
        .json({ error: "Missing BAIDU_ACCESS_TOKEN or BAIDU_SITE_ID" });
    }

    const {
      start_date = "2025-01-01",
      end_date,
      method = "source/all/a",
      metrics,
    } = req.query;

    const finalEnd = end_date || new Date().toISOString().split("T")[0];
    const metricList = metrics || "pv_count,visit_count,visitor_count,ip_count";

    async function fetchData(token) {
      const url =
        "https://openapi.baidu.com/rest/2.0/tongji/report/getData" +
        `?access_token=${encodeURIComponent(token)}` +
        `&site_id=${encodeURIComponent(siteId)}` +
        `&method=${encodeURIComponent(method)}` +
        `&start_date=${encodeURIComponent(start_date)}` +
        `&end_date=${encodeURIComponent(finalEnd)}` +
        `&metrics=${encodeURIComponent(metricList)}`;

      const resp = await fetch(url);
      return resp.json();
    }

    // 第一次请求
    let data = await fetchData(accessToken);

    // 如果返回 token 过期
    if (data.error_code === 111 || data.error === "invalid_access_token") {
      if (!refreshToken || !clientId || !clientSecret) {
        return res
          .status(401)
          .json({ error: "Access token expired, no refresh credentials" });
      }

      // 刷新 token
      const refreshUrl =
        "https://openapi.baidu.com/oauth/2.0/token" +
        `?grant_type=refresh_token` +
        `&refresh_token=${encodeURIComponent(refreshToken)}` +
        `&client_id=${encodeURIComponent(clientId)}` +
        `&client_secret=${encodeURIComponent(clientSecret)}`;

      const refreshResp = await fetch(refreshUrl);
      const refreshData = await refreshResp.json();

      if (refreshData.access_token) {
        accessToken = refreshData.access_token;
        // 这里要更新环境变量存储（比如写到数据库或 KV，不然下次还是旧的）
        // process.env.BAIDU_ACCESS_TOKEN = refreshData.access_token;

        // 再试一次
        data = await fetchData(accessToken);
      } else {
        return res
          .status(401)
          .json({ error: "Failed to refresh token", detail: refreshData });
      }
    }

    res.setHeader("Access-Control-Allow-Origin", "*");
    return res.status(200).json(data);
  } catch (err) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    return res.status(500).json({ error: "Fetch failed", detail: String(err) });
  }
}
