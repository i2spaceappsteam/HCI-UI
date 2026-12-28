/**
 * Hotel Price API – request/response mapping (Phase 3).
 */

import {
  normalizeRateOffer,
  normalizePhysicalRoom,
  normalizeRawRateOfferFields,
  getOfferPhysicalRoomCount,
  getHotelRoomsErrorMessage,
} from "./hotelRateOfferMapper";

function num(val, fallback = 0) {
  if (val === null || val === undefined || val === "") return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function getHotelPriceErrorMessage(res) {
  return getHotelRoomsErrorMessage(res);
}

export function hasBlockingPriceErrors(res) {
  const msg = getHotelPriceErrorMessage(res);
  if (!msg) return false;
  const hotels = res?.hotels ?? res?.data?.hotels;
  return !hotels;
}

export function parseRatePlansFromCheckout(hotelParams = {}, selectedHotelInfo = {}) {
  let ratePlansObj = [];
  try {
    if (typeof hotelParams.ratePlans === "string") {
      ratePlansObj = JSON.parse(hotelParams.ratePlans);
    } else if (Array.isArray(hotelParams.ratePlans)) {
      ratePlansObj = hotelParams.ratePlans;
    }
  } catch {
    ratePlansObj = [];
  }

  const selectedOffer = selectedHotelInfo?.selectedRateOffers?.[0];
  const fromRedux =
    selectedOffer?.ratePlan?.ratePlanId ??
    selectedHotelInfo?.selectedRooms?.[0]?.ratePlanId;
  const fromUrl = ratePlansObj.map((rp) => rp?.ratePlanId).filter(Boolean);

  const fromReduxIds = (selectedHotelInfo?.selectedRateOffers || [])
    .map((o) => o?.ratePlan?.ratePlanId)
    .filter(Boolean);
  const selectedRatePlanIds =
  fromUrl.length > 0 ? fromUrl : fromReduxIds.length > 0 ? fromReduxIds : fromRedux ? [fromRedux] : [];

  const selectedRatePlanId = selectedRatePlanIds[0] || "";

  return { ratePlansObj, selectedRatePlanId, selectedRatePlanIds };
}

/**
 * Build Price API request per new contract. Returns { ok, body, selectedRatePlanId, error }.
 */
export function buildHotelPriceRequest(hotelParams = {}, selectedHotelInfo = {}) {
  const { selectedRatePlanId, selectedRatePlanIds } = parseRatePlansFromCheckout(
    hotelParams,
    selectedHotelInfo
  );
  const ratePlanIds = selectedRatePlanIds.length > 0 ? selectedRatePlanIds : selectedRatePlanId ? [selectedRatePlanId] : [];

  const selectedOffers = selectedHotelInfo?.selectedRateOffers || [];
  const suppliersFromSelection = selectedOffers
    .map((o) => o?.ratePlan?.supplierParameter || o?.ratePlan?.supplierParamter || "")
    .filter(Boolean);
  let supplierParameter = "";
  if (suppliersFromSelection.length === selectedOffers.length && selectedOffers.length > 0) {
    const unique = new Set(suppliersFromSelection);
    if (unique.size === 1) supplierParameter = suppliersFromSelection[0];
  }
  if (!supplierParameter) {
    const urlSupplier = (hotelParams.supplierParameter || hotelParams.supplierParamter || "").trim();
    if (
      urlSupplier &&
      (selectedOffers.length === 0 ||
        selectedOffers.every(
          (o) =>
            (o?.ratePlan?.supplierParameter || o?.ratePlan?.supplierParamter || urlSupplier) ===
            urlSupplier
        ))
    ) {
      supplierParameter = urlSupplier;
    }
  }

  const traceId = hotelParams.traceId || selectedHotelInfo?.traceId || "";
  const hotelCode = hotelParams.hotelCode || selectedHotelInfo?.hotelCode || "";
  const roomsId =
    hotelParams.roomsId || selectedHotelInfo?.roomsId || "";

  if (!traceId) {
    return { ok: false, error: "Missing trace ID for pricing. Please search again." };
  }
  if (!hotelCode) {
    return { ok: false, error: "Missing hotel code for pricing." };
  }
  if (!roomsId) {
    return { ok: false, error: "Missing rooms session id. Please reselect your room." };
  }
  if (!ratePlanIds.length) {
    return { ok: false, error: "Missing selected rate plan. Please go back and select a room rate." };
  }
  if (!supplierParameter) {
    return {
      ok: false,
      error: "Missing supplier parameter for the selected rate. Please reselect your room.",
    };
  }

  const body = {
    traceId,
    hotelCode,
    roomsId,
    supplierParameter,
    ratePlans: ratePlanIds.map((ratePlanId) => ({ ratePlanId })),
  };

  return {
    ok: true,
    body,
    selectedRatePlanId: ratePlanIds[0],
    selectedRatePlanIds: ratePlanIds,
  };
}

export function extractHotelPriceHotels(res) {
  return res?.hotels ?? res?.data?.hotels ?? null;
}

export function findSelectedRateOffer(rateOffers, selectedRatePlanId) {
  if (!Array.isArray(rateOffers) || !selectedRatePlanId) return null;
  const id = String(selectedRatePlanId);
  return (
    rateOffers.find((o) => String(o?.ratePlan?.ratePlanId ?? "") === id) ?? null
  );
}

export function findSelectedRateOffers(rateOffers, selectedRatePlanIds) {
  const ids = Array.isArray(selectedRatePlanIds)
    ? selectedRatePlanIds.map(String).filter(Boolean)
    : [];
  if (!ids.length) return [];
  return ids
    .map((id) => findSelectedRateOffer(rateOffers, id))
    .filter(Boolean);
}

function buildCombineRoomFromMatchedOffers({
  matchedOffers,
  hotels = {},
  priceSummary,
  selectedHotelInfo = {},
  hasPolicy,
}) {
  const list = Array.isArray(matchedOffers) ? matchedOffers : [];
  if (list.length === 1) {
    return buildCombineRoomFromRateOffer({
      matchedOffer: list[0],
      hotels,
      priceSummary,
      selectedHotelInfo,
      hasPolicy,
    });
  }
  if (!list.length) return [];

  const normalizedList = list.map((m, i) => normalizeRateOffer(m, i));
  const primaryPlan = normalizedList[0]?.ratePlan || {};
  const priceDetails = priceSummaryToDetails(priceSummary, primaryPlan.price);
  const combineRooms = normalizedList.flatMap((n) =>
    (n.rooms || []).map((r) => ({
      roomId: r.roomId,
      roomName: r.roomName,
      roomType: r.roomTypeId || r.roomName,
      ratePlanName: n.ratePlan?.ratePlanName || r.roomName,
      price: 0,
      cancellationPolicy: n.ratePlan?.cancellationPolicy || [],
      lastCancellationDate: n.ratePlan?.lastCancellationDate || null,
      refundable: n.ratePlan?.refundable,
      inclusions: n.ratePlan?.inclusions,
      mealPlan: n.ratePlan?.mealPlan,
    }))
  );

  const cancelCandidates = [
    ...normalizedList.map((n) => n.ratePlan?.cancellationPolicy),
    hotels.cancellationPolicy,
    selectedHotelInfo?.selectedRooms?.[0]?.cancellationPolicy,
  ];
  let resolvedCancellation = [];
  for (const cand of cancelCandidates) {
    if (hasPolicy(cand)) {
      resolvedCancellation = cand;
      break;
    }
  }

  return [
    {
      combineRooms,
      cancellationPolicy: resolvedCancellation,
      lastCancellationDate: primaryPlan.lastCancellationDate || null,
      inclusions: primaryPlan.inclusions || [],
      mealPlan: primaryPlan.ratePlanName || primaryPlan.mealPlan || "",
      price: priceDetails.total,
      agentMarkup: priceDetails.agentMarkup,
      priceDetails,
    },
  ];
}

function priceSummaryToDetails(priceSummary, ratePlanPrice = {}) {
  const summary = priceSummary && typeof priceSummary === "object" ? priceSummary : {};
  const rp = ratePlanPrice && typeof ratePlanPrice === "object" ? ratePlanPrice : {};
  const base = summary.base != null ? num(summary.base) : num(rp.base);
  const tax = summary.tax != null ? num(summary.tax) : num(rp.tax);
  const discount = summary.discount != null ? num(summary.discount) : num(rp.discount);
  const otherCharges =
    summary.otherCharges != null ? num(summary.otherCharges) : num(rp.otherCharges);
  const extraGuestCharges =
    summary.extraGuestCharges != null
      ? num(summary.extraGuestCharges)
      : num(rp.extraGuestCharges);
  const agentMarkup =
    summary.agentMarkup != null ? num(summary.agentMarkup) : num(rp.agentMarkup);
  const total =
    summary.total != null
      ? num(summary.total)
      : num(rp.total, base + tax + otherCharges + extraGuestCharges - discount);

  return {
    base,
    tax,
    discount,
    total,
    totalBasePrice: base,
    totalTax: tax,
    otherCharges,
    extraGuestCharges,
    agentMarkup,
    markup: num(summary.markup ?? rp.markup, 0),
    adminCommission: num(summary.adminCommission ?? rp.adminCommission, 0),
  };
}

/**
 * Build combineRoom[0] from matched rate offer + hotel priceSummary (no per-room price multiplication).
 */
export function buildCombineRoomFromRateOffer({
  matchedOffer,
  hotels = {},
  priceSummary,
  selectedHotelInfo = {},
  hasPolicy,
}) {
  const normalized = normalizeRateOffer(matchedOffer, 0);
  const ratePlan = normalized.ratePlan || {};
  const priceDetails = priceSummaryToDetails(
    priceSummary,
    ratePlan.price
  );
  const grandTotal = priceDetails.total;

  const physicalRooms = (normalized.rooms || []).map((r, i) =>
    normalizePhysicalRoom(r, i)
  );
  const roomCount =
    getOfferPhysicalRoomCount(normalized) || physicalRooms.length || 1;

  const combineRooms =
    physicalRooms.length > 0
      ? physicalRooms.map((r) => ({
          roomId: r.roomId,
          roomName: r.roomName,
          roomType: r.roomTypeId || r.roomName,
          ratePlanName: ratePlan.ratePlanName || r.roomName,
          price: 0,
          cancellationPolicy: ratePlan.cancellationPolicy || [],
          lastCancellationDate: ratePlan.lastCancellationDate || null,
          refundable: ratePlan.refundable,
          inclusions: ratePlan.inclusions,
          mealPlan: ratePlan.mealPlan,
        }))
      : [
          {
            roomName:
              selectedHotelInfo?.selectedRooms?.[0]?.roomName ||
              ratePlan.ratePlanName ||
              "Selected room",
            ratePlanName: ratePlan.ratePlanName,
            price: 0,
            cancellationPolicy: ratePlan.cancellationPolicy || [],
            refundable: ratePlan.refundable,
          },
        ];

  while (combineRooms.length < roomCount) {
    combineRooms.push({
      ...combineRooms[combineRooms.length - 1],
      roomName: `${combineRooms[0]?.roomName || "Room"} (${combineRooms.length + 1})`,
    });
  }

  const cancelCandidates = [
    ratePlan.cancellationPolicy,
    hotels.cancellationPolicy,
    selectedHotelInfo?.selectedRooms?.[0]?.cancellationPolicy,
    selectedHotelInfo?.selectedRateOffers?.[0]?.ratePlan?.cancellationPolicy,
  ];
  let resolvedCancellation = [];
  for (const cand of cancelCandidates) {
    if (hasPolicy(cand)) {
      resolvedCancellation = cand;
      break;
    }
  }

  return [
    {
      combineRooms,
      cancellationPolicy: resolvedCancellation,
      lastCancellationDate:
        ratePlan.lastCancellationDate ||
        selectedHotelInfo?.selectedRooms?.[0]?.lastCancellationDate ||
        null,
      inclusions: ratePlan.inclusions || [],
      mealPlan: ratePlan.ratePlanName || ratePlan.mealPlan || "",
      price: grandTotal,
      agentMarkup: priceDetails.agentMarkup,
      priceDetails,
    },
  ];
}

/**
 * Booking/Hold: supplierParameter from repriced RateOffers matched by RatePlanId(s).
 */
export function resolveBookingSupplierParameter(priceData = {}) {
  const planIds =
    priceData.matchedRatePlanIds?.length > 0
      ? priceData.matchedRatePlanIds.map(String)
      : priceData.matchedRatePlanId
        ? [String(priceData.matchedRatePlanId)]
        : [];

  if (!planIds.length) {
    return {
      ok: false,
      error: "Missing selected rate plan. Please reprice from checkout.",
    };
  }

  const rateOffers = priceData.rateOffers || [];
  const suppliers = [];

  for (const id of planIds) {
    const offer = findSelectedRateOffer(rateOffers, id);
    if (!offer) {
      return {
        ok: false,
        error: `Repriced offer not found for rate plan ${id}. Please return to checkout and refresh pricing.`,
      };
    }
    const sp = offer.ratePlan?.supplierParameter ?? "";
    if (!sp) {
      return {
        ok: false,
        error: `Supplier parameter missing on repriced rate plan ${id}.`,
      };
    }
    suppliers.push(sp);
  }

  const unique = new Set(suppliers);
  if (unique.size !== 1) {
    return {
      ok: false,
      error: "Selected rates use different supplier parameters; cannot submit one booking.",
    };
  }

  return { ok: true, supplierParameter: suppliers[0], ratePlanIds: planIds };
}

export function mapHotelPriceResponse(
  res,
  {
    selectedRatePlanId,
    selectedRatePlanIds = [],
    selectedHotelInfo = {},
    hotelParams = {},
    hasPolicy = () => false,
  } = {}
) {
  const errors = getHotelPriceErrorMessage(res);
  const hotels = extractHotelPriceHotels(res);
  if (!hotels) {
    return { ok: false, error: errors || "Failed to fetch hotel pricing details." };
  }

  const rootMeta = {
    purchaseType: res?.purchaseType,
    repriceId: res?.repriceId,
    traceId: res?.traceId || hotelParams.traceId,
    currencyISOCode: res?.currencyISOCode,
    sessionInfo: res?.sessionInfo,
    isPriceChange: res?.isPriceChange,
    roomsId: res?.roomsId || hotels.roomsId || hotelParams.roomsId,
  };

  let combineRoom = [];
  let matchedOffer = null;
  let rateOffers = (hotels.rateOffers ?? hotels.RateOffers ?? []).map((o, i) =>
    normalizeRateOffer(normalizeRawRateOfferFields(o), i)
  );

  const planIds =
    selectedRatePlanIds?.length > 0
      ? selectedRatePlanIds
      : selectedRatePlanId
        ? [selectedRatePlanId]
        : [];
  const matchedOffers =
    planIds.length > 0 ? findSelectedRateOffers(rateOffers, planIds) : [];

  if (!Array.isArray(rateOffers) || rateOffers.length === 0) {
    return {
      ok: false,
      error: errors || "Price response is missing hotels.rateOffers.",
    };
  }

  if (matchedOffers.length !== planIds.length) {
    const missing = planIds.filter(
      (id) => !findSelectedRateOffer(rateOffers, id)
    );
    return {
      ok: false,
      error: `Price response has no rate offer matching selected rate plan(s) (${missing.join(", ")}).`,
    };
  }

  matchedOffer = matchedOffers[0] ?? null;
  combineRoom = buildCombineRoomFromMatchedOffers({
    matchedOffers,
    hotels,
    priceSummary: hotels.priceSummary,
    selectedHotelInfo,
    hasPolicy,
  });

  const normalizedSelected = matchedOffers.map((m, i) => normalizeRateOffer(m, i));
  const normalizedMatch = normalizedSelected.length === 1 ? normalizedSelected[0] : null;

  const suppliersFromOffers = normalizedSelected
    .map((o) => o?.ratePlan?.supplierParameter ?? "")
    .filter(Boolean);
  if (
    suppliersFromOffers.length !== normalizedSelected.length ||
    new Set(suppliersFromOffers).size !== 1
  ) {
    return {
      ok: false,
      error: "Repriced rate offers are missing or disagree on supplier parameter.",
    };
  }
  const priceSupplierParam = suppliersFromOffers[0];

  const resolvedCancellationPolicy =
    (hasPolicy(normalizedMatch?.ratePlan?.cancellationPolicy)
      ? normalizedMatch.ratePlan.cancellationPolicy
      : null) ||
    (hasPolicy(hotels.cancellationPolicy) ? hotels.cancellationPolicy : null) ||
    (hasPolicy(combineRoom?.[0]?.cancellationPolicy)
      ? combineRoom[0].cancellationPolicy
      : null) ||
    (hasPolicy(selectedHotelInfo?.selectedRooms?.[0]?.cancellationPolicy)
      ? selectedHotelInfo.selectedRooms[0].cancellationPolicy
      : null) ||
    [];

  const {
    supplierParameter: _hotelSupplier,
    SupplierParameter: _HotelSupplier,
    rooms: _pubRooms,
    Rooms: _PubRooms,
    roomRateOffers: _rro,
    RoomRateOffers: _RRO,
    ...publicHotelFields
  } = hotels;

  const hotelPriceData = {
    ...publicHotelFields,
    hotelCode: hotels.hotelCode || hotelParams.hotelCode,
    rateOffers,
    priceSummary: hotels.priceSummary ?? hotels.PriceSummary,
    selectedRateOffer: normalizedSelected.length === 1 ? normalizedMatch : null,
    selectedRateOffers: normalizedSelected,
    matchedRatePlanId: planIds[0] || selectedRatePlanId,
    matchedRatePlanIds: planIds,
    cancellationPolicy: resolvedCancellationPolicy,
    combineRoom,
    traceId: rootMeta.traceId,
    repriceId: rootMeta.repriceId,
    purchaseType: rootMeta.purchaseType || "instant",
    currencyISOCode: rootMeta.currencyISOCode || "INR",
    sessionInfo: rootMeta.sessionInfo,
    isPriceChange: rootMeta.isPriceChange,
    supplierParameter: priceSupplierParam,
    roomsId: rootMeta.roomsId,
  };

  return { ok: true, hotelPriceData, warnings: hotels.warningsMessage, rootMeta };
}