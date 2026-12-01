import React, { useState, useEffect, useMemo } from "react";
import { Spin, Button, Tooltip, Select, Space, message } from "antd";
import {
  ReloadOutlined,
  ExportOutlined,
  CopyOutlined,
  ApiOutlined,
} from "@ant-design/icons";
import { useSelector } from "react-redux";
import "./ApiGuide.scss";

const ApiGuide = () => {
  const [loading, setLoading] = useState(true);
  const [iframeKey, setIframeKey] = useState(0);

  // Retrieve user & auth token from Redux state
  const authState = useSelector((state) => state.auth);
  const user = authState?.user;

  // Determine user roles accurately
  const roleId = Number(user?.role ?? user?.roleId ?? user?.RoleId ?? 0);
  const roleName = String(
    user?.roleName || user?.Role?.RoleName || user?.role || ""
  )
    .toLowerCase()
    .trim();

  // Site Admin check: roleId 2 or roleName with "site admin" / "site"
  const isSiteAdmin = useMemo(() => {
    return (
      roleId === 2 ||
      roleName === "site admin" ||
      roleName === "siteadmin" ||
      roleName.includes("site")
    );
  }, [roleId, roleName]);

  // Super Admin check: roleId 1 or pure "admin" / "superadmin" (strictly NOT Site Admin)
  const isSuperAdmin = useMemo(() => {
    if (isSiteAdmin) return false;
    return (
      roleId === 1 ||
      roleName === "admin" ||
      roleName === "superadmin" ||
      roleName === "super admin"
    );
  }, [roleId, roleName, isSiteAdmin]);

  // Auth token resolution
  const token = useMemo(() => {
    let t = authState?.accessToken;
    if (!t) {
      try {
        const raw =
          localStorage.getItem("accessToken") ||
          sessionStorage.getItem("accessToken");
        if (raw) {
          t = raw.replace(/^"(.*)"$/, "$1");
        }
      } catch (e) {
        t = null;
      }
    }
    return t || "";
  }, [authState]);

  // Available swagger endpoints
  const hotelSwagger =
    import.meta.env.VITE_SWAGGER_URL ||
    (import.meta.env.VITE_HOTEL_API_BASE_URL
      ? import.meta.env.VITE_HOTEL_API_BASE_URL.replace(/\/api\/?$/, "/swagger")
      : "https://hotelapi.etravos.in/swagger");

  const adminSwagger =
    import.meta.env.VITE_ADMIN_SWAGGER_URL ||
    (import.meta.env.VITE_API_BASE_URL
      ? import.meta.env.VITE_API_BASE_URL.replace(/\/api\/?$/, "/swagger")
      : "https://hotelsadmin.etravos.in/swagger");

  // For Admin: allow toggling between Admin & Hotel Swagger
  const apiOptions = useMemo(
    () => [
      {
        label: "Hotels Admin API Swagger",
        value: adminSwagger,
      },
      {
        label: "Hotel API Swagger",
        value: hotelSwagger,
      },
    ],
    [adminSwagger, hotelSwagger]
  );

  // Default: Super Admin sees adminSwagger; Site Admin and other users see hotelSwagger
  const [selectedBaseUrl, setSelectedBaseUrl] = useState(() =>
    isSuperAdmin ? adminSwagger : hotelSwagger
  );

  // Keep in sync when user/admin status resolves
  useEffect(() => {
    setSelectedBaseUrl(isSuperAdmin ? adminSwagger : hotelSwagger);
  }, [isSuperAdmin, adminSwagger, hotelSwagger]);

  // Build the complete Swagger URL with token query parameter
  const swaggerUrl = useMemo(() => {
    const base = (selectedBaseUrl || hotelSwagger).replace(/\/+$/, "");
    const tokenParam = token ? `?token=${encodeURIComponent(token)}` : "";
    return `${base}/index.html${tokenParam}`;
  }, [selectedBaseUrl, hotelSwagger, token]);

  const handleRefresh = () => {
    setLoading(true);
    setIframeKey((prev) => prev + 1);
  };

  const handleCopyToken = () => {
    if (!token) {
      message.warning("No access token found in session.");
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(token);
      message.success("Bearer token copied to clipboard!");
    } else {
      message.info("Token: " + token.slice(0, 20) + "...");
    }
  };

  const handleOpenExternal = () => {
    window.open(swaggerUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="api-guide-container">
      <div className="row">
        <div className="col-12">
          <div className="card api-guide-card">
            <div className="card-header card-header--2 d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div>
                <h5 className="mb-0 d-flex align-items-center gap-2">
                  <ApiOutlined style={{ color: "#0052cc" }} /> API Guide & Reference
                </h5>
                <div className="api-guide-subtitle">
                  {isSuperAdmin && selectedBaseUrl === adminSwagger
                    ? "Hotels Admin API Swagger Documentation & Testing"
                    : "Hotel API Swagger Documentation & Testing"}
                </div>
              </div>

              <Space wrap size="small">
                {/* Swagger endpoint dropdown: ONLY visible for Super Admin */}
                {isSuperAdmin && (
                  <Select
                    value={selectedBaseUrl}
                    onChange={(val) => {
                      setLoading(true);
                      setSelectedBaseUrl(val);
                    }}
                    options={apiOptions}
                    style={{ width: 230 }}
                    size="middle"
                  />
                )}

                {/* Copy Token & Reload: HIDDEN for Site Admin (only shown for Super Admin) */}
                {isSuperAdmin && !isSiteAdmin && token && (
                  <Tooltip title="Copy authorization token for Swagger/Postman">
                    <Button
                      icon={<CopyOutlined />}
                      onClick={handleCopyToken}
                      size="middle"
                    >
                      Copy Token
                    </Button>
                  </Tooltip>
                )}

                {isSuperAdmin && !isSiteAdmin && (
                  <Tooltip title="Reload API documentation frame">
                    <Button
                      icon={<ReloadOutlined />}
                      onClick={handleRefresh}
                      size="middle"
                    >
                      Reload
                    </Button>
                  </Tooltip>
                )}

                {/* Open in New Tab: Available for both Super Admin and Site Admin */}
                <Tooltip title="Open Swagger in a new browser tab">
                  <Button
                    type="primary"
                    icon={<ExportOutlined />}
                    onClick={handleOpenExternal}
                    size="middle"
                  >
                    Open in New Tab
                  </Button>
                </Tooltip>
              </Space>
            </div>

            <div className="card-body">
              <div className="iframe-wrapper">
                {loading && (
                  <div className="api-guide-spinner">
                    <Spin size="large" />
                    <p>
                      Loading{" "}
                      {isSuperAdmin && selectedBaseUrl === adminSwagger
                        ? "Hotels Admin API"
                        : "Hotel API"}{" "}
                      Documentation...
                    </p>
                  </div>
                )}
                <iframe
                  key={iframeKey}
                  src={swaggerUrl}
                  title="HCI Swagger API Guide"
                  className="api-guide-iframe"
                  onLoad={() => setLoading(false)}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ApiGuide;
