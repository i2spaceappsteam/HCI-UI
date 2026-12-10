import React, { useState, useMemo } from "react";
import { Row, Col, Tag, Badge, Tooltip, Modal, Button, Popover } from "antd";
import moment from "moment";
import queryString from "query-string";
import parse from "html-react-parser";
import { useNavigate } from "react-router";
import { useSelector } from "react-redux";
import {
  StarFilled,
  CalendarOutlined,
  UserOutlined,
  CheckCircleFilled,
  EnvironmentOutlined,
  SafetyCertificateOutlined,
  ArrowLeftOutlined,
  CoffeeOutlined,
  InfoCircleOutlined,
  CheckOutlined,
  QuestionCircleOutlined
} from "@ant-design/icons";
import "./HotelDetailsBox.scss";

const ImBaseUrl = import.meta.env.VITE_Image_URL;

const HotelDetailsBox = ({ Ids, hotelDetailsObj, hotelSearchData = {} }) => {
  const history = useNavigate();
  const [selectedImage, setSelectedImage] = useState(null);
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const selectedHotelInfo = useSelector((state) => state.hotel.selectedHotelInfo);

  // Collect all available images from Redux store & props (hotel photos + room photos)
  const allImages = useMemo(() => {
    const list = [];
    const addImg = (src) => {
      if (typeof src === "string" && src.trim() && !list.includes(src.trim())) {
        list.push(src.trim());
      } else if (src && typeof src === "object" && src.url && !list.includes(src.url)) {
        list.push(src.url);
      }
    };

    if (Array.isArray(hotelDetailsObj?.images)) {
      hotelDetailsObj.images.forEach(addImg);
    }
    if (Array.isArray(hotelDetailsObj?.imageList)) {
      hotelDetailsObj.imageList.forEach(addImg);
    }
    if (Array.isArray(hotelDetailsObj?.roomImages)) {
      hotelDetailsObj.roomImages.forEach(addImg);
    }
    if (Array.isArray(selectedHotelInfo?.images)) {
      selectedHotelInfo.images.forEach(addImg);
    }
    if (Array.isArray(selectedHotelInfo?.roomImages)) {
      selectedHotelInfo.roomImages.forEach(addImg);
    }
    return list;
  }, [hotelDetailsObj, selectedHotelInfo]);

  const defaultImg = ImBaseUrl ? `${ImBaseUrl}images/htImgs/no_img.png` : "/images/hotels/no_photo.png";
  const activeImg = selectedImage || (allImages.length > 0 ? allImages[0] : defaultImg);

  const parseStayDate = (d) => {
    if (!d || typeof d !== "string") return null;
    const clean = d.trim();
    if (!clean || clean.startsWith("0001") || clean.startsWith("1900")) return null;
    const formats = [
      "YYYY-MM-DD",
      "YYYY-MM-DDTHH:mm:ss.SSSZ",
      "YYYY-MM-DDTHH:mm:ss",
      "YYYY-MM-DD HH:mm:ss",
      "DD-MM-YYYY HH:mm:ss",
      "DD-MM-YYYY",
      "DD/MM/YYYY HH:mm:ss",
      "DD/MM/YYYY",
      "DD-MMM-YYYY",
      "DD MMM YYYY",
      "DD MMM, YYYY",
    ];
    const m = moment(clean, formats, true);
    if (m.isValid()) return m;
    const fallback = moment(clean);
    return fallback.isValid() && fallback.year() > 1900 ? fallback : null;
  };

  const checkInMoment = useMemo(
    () =>
      parseStayDate(hotelSearchData?.checkInDate) ||
      parseStayDate(hotelSearchData?.checkIn) ||
      parseStayDate(selectedHotelInfo?.checkInDate) ||
      parseStayDate(hotelDetailsObj?.checkInDate) ||
      parseStayDate(hotelDetailsObj?.checkIn),
    [hotelSearchData, selectedHotelInfo, hotelDetailsObj]
  );

  const checkOutMoment = useMemo(
    () =>
      parseStayDate(hotelSearchData?.checkOutDate) ||
      parseStayDate(hotelSearchData?.checkOut) ||
      parseStayDate(selectedHotelInfo?.checkOutDate) ||
      parseStayDate(hotelDetailsObj?.checkOutDate) ||
      parseStayDate(hotelDetailsObj?.checkOut),
    [hotelSearchData, selectedHotelInfo, hotelDetailsObj]
  );

  const noOfNights = () => {
    if (checkInMoment && checkOutMoment) {
      const diff = checkOutMoment.clone().startOf("day").diff(checkInMoment.clone().startOf("day"), "days");
      return Math.max(1, diff);
    }
    return 1;
  };

  const gotoHotelDetail = (hotelCode) => {
    if (window.history.length > 1) {
      history(-1);
    } else {
      const queryObj = {
        hotelId: hotelCode || hotelDetailsObj?.hotelCode,
        traceId: Ids?.traceId || hotelDetailsObj?.traceId,
        supplier: hotelSearchData?.supplier,
      };
      const query = queryString.stringify(queryObj);
      history(`/hotels/detail?${query}`);
    }
  };

  // Guest count summary
  const guestSummary = () => {
    let adults = 0;
    let childs = 0;
    let rooms = 0;

    if (hotelSearchData?.roomGuests && Array.isArray(hotelSearchData.roomGuests)) {
      rooms = hotelSearchData.roomGuests.length;
      hotelSearchData.roomGuests.forEach((rg) => {
        adults += Number(rg.noOfAdults || 0);
        childs += Number(rg.noOfChilds || 0);
      });
    } else {
      rooms = 1;
      adults = 2;
    }

    return {
      rooms: rooms || 1,
      adults: adults || 1,
      childs: childs || 0,
      totalGuests: (adults || 1) + (childs || 0),
    };
  };

  const guests = guestSummary();
  const nights = noOfNights();

  // Room details
  const roomData = hotelDetailsObj?.combineRoom?.[0]?.combineRooms?.[0] || hotelDetailsObj?.combineRoom?.[0] || {};
  const roomName = roomData?.ratePlanName || roomData?.roomName || "Standard Selected Room";
  const mealPlan = roomData?.mealPlan || roomData?.boardName || "";

  // Inclusions
  const inclusions = hotelDetailsObj?.combineRoom?.[0]?.inclusions || roomData?.inclusions || [];

  const extractPolicyList = (rawPolicy) => {
    if (!rawPolicy) return [];
    if (Array.isArray(rawPolicy)) return rawPolicy;
    if (typeof rawPolicy === "object") {
      if (Array.isArray(rawPolicy.cancellationPolicy)) return rawPolicy.cancellationPolicy;
      if (Array.isArray(rawPolicy.cancellationPolicies)) return rawPolicy.cancellationPolicies;
      if (Array.isArray(rawPolicy.policies)) return rawPolicy.policies.map(p => typeof p === "string" ? { policies: p } : p);
      if (Array.isArray(rawPolicy.rules)) return rawPolicy.rules;
      return [rawPolicy];
    }
    if (typeof rawPolicy === "string" && rawPolicy.trim()) {
      return [{ policies: rawPolicy }];
    }
    return [];
  };

  const getRulePenaltyAmount = (rule) => {
    if (!rule) return 0;
    const val = rule.penaltyAmount ?? rule.PenaltyAmount ?? rule.amount ?? rule.Amount ?? rule.penalty ?? rule.Penalty ?? rule.chargeAmount ?? 0;
    return Number(String(val).replace(/[^0-9.-]/g, "")) || 0;
  };

  const getRuleFromDate = (rule) => {
    if (!rule) return "";
    return (
      rule.fromDate ||
      rule.FromDate ||
      rule.from ||
      rule.From ||
      rule.startDate ||
      rule.StartDate ||
      rule.cancellationFromDate ||
      rule.CancellationFromDate ||
      rule.policyDate ||
      ""
    );
  };

  const getRuleToDate = (rule) => {
    if (!rule) return "";
    return (
      rule.toDate ||
      rule.ToDate ||
      rule.to ||
      rule.To ||
      rule.endDate ||
      rule.EndDate ||
      rule.cancellationToDate ||
      rule.CancellationToDate ||
      ""
    );
  };

  // Cancellation policies from all possible API locations
  const cancellationPolicies = useMemo(() => {
    const candidates = [
      hotelDetailsObj?.cancellationPolicy,
      hotelDetailsObj?.combineRoom?.[0]?.combineRooms?.[0]?.cancellationPolicy,
      hotelDetailsObj?.combineRoom?.[0]?.cancellationPolicy,
      hotelDetailsObj?.rooms?.[0]?.ratePlans?.[0]?.cancellationPolicy,
      hotelDetailsObj?.rooms?.[0]?.cancellationPolicy,
      roomData?.ratePlans?.[0]?.cancellationPolicy,
      roomData?.cancellationPolicy,
      hotelDetailsObj?.cancellationPolicies,
      selectedHotelInfo?.selectedRooms?.[0]?.cancellationPolicy,
      selectedHotelInfo?.cancellationPolicy,
    ];

    for (const cand of candidates) {
      const list = extractPolicyList(cand);
      if (Array.isArray(list) && list.length > 0) {
        return list;
      }
    }
    return [];
  }, [hotelDetailsObj, roomData, selectedHotelInfo]);

  const formatCancellationPenalty = (rule) => {
    if (!rule) return "Free";
    const penalty = rule.penaltyAmount ?? rule.amount ?? rule.penalty ?? 0;
    const penaltyStr = String(penalty).trim();
    const penaltyNum = Number(penaltyStr.replace(/[^0-9.-]/g, ""));
    const chargeType = String(rule.chargeType || "").trim().toLowerCase();

    if (penaltyNum === 0 || penaltyStr === "0") {
      return "Free (₹0)";
    }

    if (
      chargeType.includes("percent") ||
      chargeType.includes("pct") ||
      chargeType === "%" ||
      rule.chargeType === 1 ||
      rule.chargeType === "1" ||
      penaltyStr.includes("%")
    ) {
      return `${penaltyStr.replace("%", "")}%`;
    }

    if (chargeType.includes("night") || rule.chargeType === 3 || rule.chargeType === "3") {
      return `${penaltyNum} Night${penaltyNum > 1 ? "s" : ""}`;
    }

    if (penaltyNum > 0 && penaltyNum <= 100 && !rule.currency && !rule.currencyCode) {
      return `${penaltyNum}%`;
    }

    return `₹${penaltyNum.toLocaleString("en-IN")}`;
  };

  const parseDateStr = (d, format = "DD MMM, YYYY") => {
    if (!d || typeof d !== "string") return "";
    const clean = d.trim();
    if (clean.startsWith("0001") || clean.startsWith("1900")) return "";
    const formats = [
      "DD-MM-YYYY HH:mm:ss",
      "DD-MM-YYYY hh:mm:ss A",
      "DD-MM-YYYY hh:mm A",
      "DD-MM-YYYY HH:mm",
      "DD-MM-YYYY",
      "DD/MM/YYYY HH:mm:ss",
      "DD/MM/YYYY hh:mm:ss A",
      "DD/MM/YYYY hh:mm A",
      "DD/MM/YYYY HH:mm",
      "DD/MM/YYYY",
      "YYYY-MM-DDTHH:mm:ss.SSSZ",
      "YYYY-MM-DDTHH:mm:ss",
      "YYYY-MM-DD HH:mm:ss",
      "YYYY-MM-DD",
    ];
    const m = moment(clean, formats, true);
    if (m.isValid()) return m.format(format);
    const fallback = moment(clean);
    return fallback.isValid() ? fallback.format(format) : clean.split(" ")[0];
  };

  const renderCancellationText = (cancel) => {
    if (!cancel) return null;

    // Check if policies is a full descriptive string
    const rawPolicies = Array.isArray(cancel.policies)
      ? cancel.policies.join(" ")
      : typeof cancel.policies === "string"
        ? cancel.policies
        : "";

    const isGenericWord =
      !rawPolicies ||
      ["fixed", "percentage", "percent", "amount", "night", "nights"].includes(rawPolicies.trim().toLowerCase());

    if (!isGenericWord && rawPolicies.length > 15) {
      return <span>{parse(rawPolicies)}</span>;
    }

    const fromDateVal = getRuleFromDate(cancel);
    const toDateVal = getRuleToDate(cancel);
    const fromDateStr = parseDateStr(fromDateVal);
    const toDateStr = parseDateStr(toDateVal);
    const penalty = cancel.penaltyAmount ?? cancel.PenaltyAmount ?? cancel.amount ?? cancel.Amount ?? cancel.penalty ?? cancel.Penalty ?? 0;
    const penaltyNum = getRulePenaltyAmount(cancel);
    const penaltyDisplay = formatCancellationPenalty(cancel);

    if (penaltyNum === 0 || String(penalty) === "0") {
      // Find the first rule that introduces charges to determine the free cancellation deadline
      const firstPenaltyRule = cancellationPolicies.find((p) => {
        return getRulePenaltyAmount(p) > 0;
      });
      const penaltyDate = getRuleFromDate(firstPenaltyRule);
      const penaltyFromDateStr = penaltyDate ? parseDateStr(penaltyDate) : "";
      // The deadline before which cancellation is free is the start of charges (penaltyFromDateStr)
      const freeDeadlineStr = penaltyFromDateStr || toDateStr;

      if (freeDeadlineStr) {
        return (
          <span>
            Cancellation before <strong>{freeDeadlineStr}</strong>: <strong style={{ color: "#16a34a" }}>Free Cancellation (₹0 charge)</strong>
          </span>
        );
      }
      if (fromDateStr) {
        return (
          <span>
            From <strong>{fromDateStr}</strong>: <strong style={{ color: "#16a34a" }}>Free Cancellation (₹0 charge)</strong>
          </span>
        );
      }
      return <strong style={{ color: "#16a34a" }}>Free Cancellation (₹0 charge)</strong>;
    }

    if (fromDateStr && toDateStr) {
      return (
        <span>
          Cancellation between <strong>{fromDateStr}</strong> and <strong>{toDateStr}</strong>:{" "}
          <strong style={{ color: "#dc2626" }}>{penaltyDisplay} cancellation fee</strong>
        </span>
      );
    }

    if (fromDateStr) {
      return (
        <span>
          Cancellation on or after <strong>{fromDateStr}</strong>:{" "}
          <strong style={{ color: "#dc2626" }}>{penaltyDisplay} cancellation fee</strong>
        </span>
      );
    }

    return <span>Cancellation fee: <strong style={{ color: "#dc2626" }}>{penaltyDisplay}</strong></span>;
  };

  const isRefundable =
    roomData?.refundable ??
    (cancellationPolicies.length > 0 &&
      cancellationPolicies.some(p => {
        const pNum = Number(p.penaltyAmount || 0);
        return pNum === 0 || String(p.penaltyAmount) === "0";
      }));

  const displayPolicies = useMemo(() => {
    let list = Array.isArray(cancellationPolicies) ? [...cancellationPolicies] : [];
    if (list.length === 0) return [];

    const hasFreeRule = list.some((p) => {
      const pNum = Number(String(p?.penaltyAmount ?? p?.amount ?? p?.penalty ?? 0).replace(/[^0-9.-]/g, ""));
      return pNum === 0 || String(p?.penaltyAmount) === "0";
    });

    const firstPenalty = list.find((p) => {
      return getRulePenaltyAmount(p) > 0;
    });

    if (isRefundable && !hasFreeRule && firstPenalty?.fromDate) {
      list.unshift({
        fromDate: hotelSearchData?.checkInDate || hotelDetailsObj?.request?.checkInDate || "",
        toDate: firstPenalty.fromDate,
        penaltyAmount: 0,
        chargeType: "free"
      });
    }

    return list;
  }, [cancellationPolicies, isRefundable, hotelSearchData, hotelDetailsObj]);

  const resolvedLastCancellationDate = useMemo(() => {
    // 1. Look for the first rule that introduces charges to determine the true cancellation deadline
    const firstPenaltyRule = cancellationPolicies.find((p) => {
      return getRulePenaltyAmount(p) > 0;
    });

    const penaltyDate = getRuleFromDate(firstPenaltyRule);
    if (penaltyDate) {
      const penaltyDateStr = parseDateStr(penaltyDate, "DD-MMM-YYYY");
      if (penaltyDateStr) return penaltyDateStr;
    }

    // 2. Look for free rule's toDate if available
    const freeRule = cancellationPolicies.find((p) => {
      const pNum = getRulePenaltyAmount(p);
      return pNum === 0;
    });
    const freeToDate = getRuleToDate(freeRule);
    if (freeToDate) {
      const toDateParsed = parseDateStr(freeToDate, "DD-MMM-YYYY");
      if (toDateParsed) return toDateParsed;
    }

    // 3. Fallback to supplier's explicit lastCancellationDate (from room, selectedHotelInfo, or hotelDetailsObj)
    const rawDate =
      selectedHotelInfo?.selectedRooms?.[0]?.lastCancellationDate ||
      selectedHotelInfo?.selectedRooms?.[0]?.LastCancellationDate ||
      selectedHotelInfo?.lastCancellationDate ||
      roomData?.lastCancellationDate ||
      roomData?.LastCancellationDate ||
      hotelDetailsObj?.combineRoom?.[0]?.combineRooms?.[0]?.lastCancellationDate ||
      hotelDetailsObj?.combineRoom?.[0]?.combineRooms?.[0]?.LastCancellationDate ||
      hotelDetailsObj?.combineRoom?.[0]?.lastCancellationDate ||
      hotelDetailsObj?.combineRoom?.[0]?.LastCancellationDate ||
      hotelDetailsObj?.rooms?.[0]?.ratePlans?.[0]?.lastCancellationDate ||
      hotelDetailsObj?.rooms?.[0]?.ratePlans?.[0]?.LastCancellationDate ||
      hotelDetailsObj?.rooms?.[0]?.lastCancellationDate ||
      hotelDetailsObj?.lastCancellationDate;

    if (rawDate && typeof rawDate === "string" && !rawDate.startsWith("0001") && !rawDate.startsWith("1900")) {
      const parsed = parseDateStr(rawDate, "DD-MMM-YYYY");
      if (parsed) return parsed;
    }

    return "";
  }, [roomData, hotelDetailsObj, cancellationPolicies, selectedHotelInfo]);

  const resolvedLastVoucherDate = useMemo(() => {
    const rawDate =
      roomData?.lastVoucherDate ||
      hotelDetailsObj?.combineRoom?.[0]?.combineRooms?.[0]?.lastVoucherDate ||
      hotelDetailsObj?.combineRoom?.[0]?.lastVoucherDate ||
      hotelDetailsObj?.rooms?.[0]?.ratePlans?.[0]?.lastVoucherDate ||
      hotelDetailsObj?.rooms?.[0]?.lastVoucherDate ||
      hotelDetailsObj?.lastVoucherDate;

    if (rawDate && typeof rawDate === "string" && !rawDate.startsWith("0001") && !rawDate.startsWith("1900")) {
      return parseDateStr(rawDate, "DD-MMM-YYYY");
    }
    return "";
  }, [roomData, hotelDetailsObj]);

  return (
    <div className="modern-hotel-details-box">
      {/* Header Bar */}
      <div className="details-box-header">
        <div className="header-title-group">
          <div className="hotel-icon-badge">🏨</div>
          <div>
            <h3 className="box-title">Hotel & Reservation Summary</h3>
            <span className="box-subtitle">Review your selected stay details before confirming</span>
          </div>
        </div>

        {hotelDetailsObj?.hotelCode && Ids !== "hotel-review" && (
          <button
            type="button"
            className="change-room-pill-btn"
            onClick={() => gotoHotelDetail(hotelDetailsObj.hotelCode)}
          >
            <ArrowLeftOutlined />
            <span>Change Room</span>
          </button>
        )}
      </div>

      {/* Main Content Layout */}
      <div className="hotel-summary-card-body">
        <div className="hotel-main-info-grid">
          {/* Left: Hotel Featured Photo & Thumbnails */}
          <div className="hotel-img-column">
            <div className="hotel-img-frame">
              <img
                src={activeImg}
                alt={hotelDetailsObj?.hotelName || "Hotel"}
                onError={(e) => {
                  e.target.src = defaultImg;
                }}
              />
              <div className="hotel-photo-badge">
                {/* <SafetyCertificateOutlined /> Verified */}
              </div>
            </div>

            {/* Thumbnail Strip if multiple photos exist */}
            {allImages.length > 1 && (
              <div className="hotel-thumbnails-row">
                {allImages.slice(0, 4).map((thumb, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`thumb-btn ${activeImg === thumb ? "active" : ""}`}
                    onClick={() => setSelectedImage(thumb)}
                    title={`Photo ${idx + 1}`}
                  >
                    <img
                      src={thumb}
                      alt={`Photo ${idx + 1}`}
                      onError={(e) => {
                        e.target.style.display = "none";
                      }}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Hotel Name, Stars & Room Details */}
          <div className="hotel-meta-details">
            <div className="meta-top-row">
              {Number(hotelDetailsObj?.starRating) > 0 && (
                <div className="star-rating-pill">
                  {[...Array(Math.min(5, Math.floor(Number(hotelDetailsObj.starRating))))].map((_, i) => (
                    <StarFilled key={i} className="star-icon" />
                  ))}
                  <span className="star-count">{hotelDetailsObj.starRating} Star Hotel</span>
                </div>
              )}
            </div>

            <h2 className="hotel-display-name">{hotelDetailsObj?.hotelName}</h2>
            {hotelDetailsObj?.hotelAddress && (
              <p className="hotel-location-row">
                <EnvironmentOutlined /> {hotelDetailsObj.hotelAddress}
              </p>
            )}

            {/* Selected Room Pill */}
            <div className="selected-room-banner">
              <span className="room-label">Selected Room:</span>
              <strong className="room-title-val">{roomName?.split(",")?.[0]}</strong>
              {mealPlan && (
                <span className="meal-plan-tag">
                  <CoffeeOutlined /> {mealPlan}
                </span>
              )}
              {hotelDetailsObj?.hotelPolicy && hotelDetailsObj.hotelPolicy.length > 0 && (
                <Button
                  type="link"
                  size="small"
                  onClick={() => setShowPolicyModal(true)}
                  style={{ marginLeft: '10px', padding: 0 }}
                >
                  View Hotel Policy
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Stay Dates Timeline & Guest Count */}
        <div className="stay-timeline-container">
          {/* Check-In */}
          <div className="timeline-date-card checkin">
            <span className="date-type-lbl">CHECK-IN</span>
            <div className="date-main-val">
              <span className="day-name">{checkInMoment ? `${checkInMoment.format("ddd")},` : ""}</span>
              <span className="date-num">{checkInMoment ? checkInMoment.format("DD MMM YYYY") : "--"}</span>
            </div>
            <span className="check-time-lbl">From 2:00 PM</span>
          </div>

          {/* Duration Badge */}
          <div className="timeline-duration-badge">
            <div className="duration-pill">
              <span>🌙 {nights} {nights > 1 ? "Nights" : "Night"}</span>
            </div>
            <div className="duration-line"></div>
          </div>

          {/* Check-Out */}
          <div className="timeline-date-card checkout">
            <span className="date-type-lbl">CHECK-OUT</span>
            <div className="date-main-val">
              <span className="day-name">{checkOutMoment ? `${checkOutMoment.format("ddd")},` : ""}</span>
              <span className="date-num">{checkOutMoment ? checkOutMoment.format("DD MMM YYYY") : "--"}</span>
            </div>
            <span className="check-time-lbl">Until 11:00 AM</span>
          </div>

          {/* Guests & Rooms */}
          <div className="timeline-guests-card">
            <span className="date-type-lbl">OCCUPANCY</span>
            <div className="guests-main-val">
              <UserOutlined className="guest-icon" />
              <span>{guests.rooms} Room{guests.rooms > 1 ? "s" : ""}, {guests.adults} Adult{guests.adults > 1 ? "s" : ""}{guests.childs > 0 ? `, ${guests.childs} Child` : ""}</span>
            </div>
            <span className="check-time-lbl">{guests.totalGuests} Total Guest{guests.totalGuests > 1 ? "s" : ""}</span>
          </div>
        </div>

        {/* Inclusions Chips List */}
        {inclusions?.length > 0 && (
          <div className="inclusions-strip-section">
            <span className="strip-title">Included in Rate:</span>
            <div className="inclusions-pills-wrap">
              {inclusions.map((inc, idx) => (
                <span key={idx} className="inclusion-pill">
                  <CheckCircleFilled className="inc-chk-icon" />
                  <span>{inc}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Cancellation Policy Alert Banner */}
        {(displayPolicies?.length > 0 || resolvedLastCancellationDate) && (
          <div className={`cancellation-policy-banner ${isRefundable ? "refundable" : "non-refundable"}`}>
            <div className="policy-banner-header">
              <InfoCircleOutlined className="banner-icon" />
              <strong>Cancellation Policy</strong>
              {isRefundable ? (
                <Tag color="success" style={{ marginLeft: 8 }}>Refundable</Tag>
              ) : (
                <Tag color="error" style={{ marginLeft: 8 }}>Non-Refundable</Tag>
              )}
            </div>
            <div className="policy-text-list">
              {resolvedLastCancellationDate && (
                <p className="policy-rule-desc" style={{ fontSize: "13.5px", fontWeight: 600, color: "#1e293b", margin: "2px 0 4px" }}>
                  Last Cancellation Date:{" "}
                  <strong style={{ color: isRefundable ? "#16a34a" : "#dc2626" }}>
                    {resolvedLastCancellationDate}
                  </strong>
                </p>
              )}
              {displayPolicies.map((cancel, index) => (
                <p key={index} className="policy-rule-desc">
                  {renderCancellationText(cancel)}
                </p>
              ))}
              {resolvedLastVoucherDate && (
                <p className="policy-rule-desc" style={{ fontSize: "13px", color: "#475569", margin: "4px 0 2px" }}>
                  Last Voucher Date: <strong style={{ color: "#dc2626" }}>{resolvedLastVoucherDate}</strong>
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      {/* Hotel Policy Modal */}
      {hotelDetailsObj?.hotelPolicy && (
        <Modal
          title={
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "16px", fontWeight: 600, color: "#0b214a" }}>
              <SafetyCertificateOutlined style={{ color: "#2563eb" }} />
              <span>Hotel Policy & Important Guidelines</span>
            </div>
          }
          open={showPolicyModal}
          onCancel={() => setShowPolicyModal(false)}
          footer={null}
          width={760}
          className="hotel-policy-details-modal"
        >
          <div className="hotel-policy-modal-body" style={{ maxHeight: "70vh", overflowY: "auto", padding: "8px 4px" }}>
            {(() => {
              const rawPolicies = Array.isArray(hotelDetailsObj.hotelPolicy)
                ? hotelDetailsObj.hotelPolicy
                : [hotelDetailsObj.hotelPolicy];

              const renderPolicyItem = (policy, idx) => {
                if (!policy) return null;

                if (typeof policy !== "string") {
                  return (
                    <div key={idx} className="policy-block-item" style={{ marginBottom: 12 }}>
                      {policy}
                    </div>
                  );
                }

                const trimmed = policy.trim();

                // If policy is already an HTML block with lists or paragraphs
                if (/<(ul|ol|li|div|p|h[1-6]|table)/i.test(trimmed)) {
                  return (
                    <div
                      key={idx}
                      className="policy-html-block"
                      style={{
                        marginBottom: 14,
                        padding: "10px 14px",
                        background: "#f8fafc",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        fontSize: "13px",
                        lineHeight: "1.6",
                        color: "#334155"
                      }}
                    >
                      {parse(trimmed)}
                    </div>
                  );
                }

                // If policy is a "Label: Value" format (e.g., "CheckIn Time-Begin: 2:00 PM")
                const colonIdx = trimmed.indexOf(":");
                if (colonIdx > 0 && colonIdx < 35 && !trimmed.toLowerCase().startsWith("http")) {
                  const label = trimmed.slice(0, colonIdx).trim();
                  const val = trimmed.slice(colonIdx + 1).trim();
                  return (
                    <div
                      key={idx}
                      className="policy-field-row"
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "8px",
                        padding: "8px 12px",
                        background: "#f8fafc",
                        borderRadius: "6px",
                        marginBottom: "8px",
                        fontSize: "13px"
                      }}
                    >
                      <strong style={{ color: "#0f172a", minWidth: "160px", flexShrink: 0 }}>
                        {label}:
                      </strong>
                      <span style={{ color: "#334155", flex: 1, lineHeight: "1.5" }}>
                        {val ? parse(val) : "—"}
                      </span>
                    </div>
                  );
                }

                // Normal single sentence or comma-separated tags/notes
                return (
                  <div
                    key={idx}
                    className="policy-regular-row"
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "10px",
                      marginBottom: "8px",
                      padding: "4px 2px",
                      fontSize: "13px",
                      color: "#334155",
                      lineHeight: "1.5"
                    }}
                  >
                    <CheckCircleFilled style={{ color: "#2563eb", marginTop: "3px", fontSize: "14px", flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>{parse(trimmed)}</div>
                  </div>
                );
              };

              return rawPolicies.map(renderPolicyItem);
            })()}
          </div>
        </Modal>
      )}
    </div>
  );
};

export default HotelDetailsBox;
