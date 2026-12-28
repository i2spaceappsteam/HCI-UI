/**
 * Hotel Rooms API – rateOffers[] mapping (new contract only).
 */

function num(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function extractHotelRoomsPayload(res) {
  if (!res || typeof res !== "object") return null;
  const data = res.data ?? res;
  const candidates = [data, data?.hotelRooms, data?.hotels].filter(Boolean);
  for (const payload of candidates) {
    const offers = payload.rateOffers ?? payload.RateOffers;
    if (Array.isArray(offers)) return payload;
  }
  return null;
}

export function getHotelRoomsErrorMessage(res) {
  const errors = res?.errors ?? res?.data?.errors ?? [];
  if (!Array.isArray(errors) || errors.length === 0) return null;
  const parts = errors
    .filter((e) => e?.errorCode || e?.errorDetail || e?.errorMessage)
    .map((e) => e.errorDetail || e.errorMessage || e.errorCode);
  return parts.length ? parts.join(" ") : null;
}

export function normalizeRatePlan(ratePlan = {}) {
  if (!ratePlan || typeof ratePlan !== "object") return null;

  const rawPrice = ratePlan.price ?? ratePlan.Price ?? {};
  const price =
    rawPrice && typeof rawPrice === "object" ? { ...rawPrice } : {};
  const total = num(price.total ?? price.Total, 0);
  const policyArr = Array.isArray(ratePlan.cancellationPolicy)
    ? ratePlan.cancellationPolicy
    : [];

  let refundable = ratePlan.refundable;
  if (refundable === undefined || refundable === null) {
    refundable =
      policyArr.length > 0
        ? policyArr.some((p) => {
            const pNum = num(
              String(p?.penaltyAmount ?? p?.amount ?? 0).replace(/[^0-9.-]/g, "")
            );
            return pNum === 0;
          })
        : false;
  }

  return {
    ...ratePlan,
    ratePlanId: ratePlan.ratePlanId ?? ratePlan.RatePlanId ?? "",
    ratePlanName: ratePlan.ratePlanName ?? ratePlan.RatePlanName ?? "",
    mealPlan: ratePlan.mealPlan ?? "",
    price: { ...price, total: price.total != null ? num(price.total) : total },
    refundable: Boolean(refundable),
    cancellationPolicy: policyArr,
    inclusions: Array.isArray(ratePlan.inclusions)
      ? [...new Set(ratePlan.inclusions.map((s) => String(s || "").trim()).filter(Boolean))]
      : [],
    supplierParameter:
      ratePlan.supplierParameter ??
      ratePlan.SupplierParameter ??
      ratePlan.supplierParamter ??
      ratePlan.SupplierParamter ??
      "",
  };
}

export function normalizePhysicalRoom(room = {}, index = 0) {
  return {
    ...room,
    roomId: String(room.roomId ?? index),
    roomTypeId: room.roomTypeId ?? "",
    roomName: room.roomName ?? "Standard Room",
    roomDesc: room.roomDesc ?? "",
    maxAdult: num(room.maxAdult ?? room.adultCount, 0),
    minChildren: num(room.minChildren ?? room.childCount, 0),
    roomImageList: Array.isArray(room.roomImageList) ? room.roomImageList : [],
  };
}

export function normalizeRawRateOfferFields(offer) {
  if (!offer || typeof offer !== "object") return offer;
  return {
    ...offer,
    noOfRooms: offer.noOfRooms ?? offer.NoOfRooms,
    rooms: offer.rooms ?? offer.Rooms ?? [],
    ratePlan: offer.ratePlan ?? offer.RatePlan ?? {},
  };
}

function parseRepeatedRoomName(rawName) {
  const clean = String(rawName || "").trim();
  if (!clean) return { name: "Standard Room", repeatCount: 1 };
  const match = clean.match(/^(.+?)(?:[\s,+]+\1)+$/i);
  if (match && match[1]) {
    const unit = match[1].trim();
    const parts = clean
      .split(new RegExp(`(?=${unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i"))
      .filter(Boolean);
    return { name: unit, repeatCount: Math.max(1, parts.length) };
  }
  return { name: clean, repeatCount: 1 };
}

export function getOfferPhysicalRoomCount(offer) {
  if (!offer) return 0;
  const noOfRooms = num(offer.noOfRooms, 0);
  const roomsLen = Array.isArray(offer.rooms) ? offer.rooms.length : 0;
  return Math.max(noOfRooms, roomsLen, 1);
}

export function normalizeRateOffer(offer, index = 0) {
  const raw = normalizeRawRateOfferFields(offer);
  const rooms = (raw?.rooms ?? []).map((r, i) => normalizePhysicalRoom(r, i));
  const ratePlan = normalizeRatePlan(raw?.ratePlan ?? raw?.RatePlan ?? {});
  const parsedFirst =
    rooms.length === 1 ? parseRepeatedRoomName(rooms[0]?.roomName) : { repeatCount: 1 };
  const noOfRooms = Math.max(
    getOfferPhysicalRoomCount({ ...raw, rooms }),
    parsedFirst.repeatCount
  );

  return {
    ...raw,
    offerKey:
      raw?.offerKey ??
      `${ratePlan?.ratePlanId || "offer"}_${index}_${rooms.map((r) => r.roomId).join("-")}`,
    noOfRooms,
    ratePlan,
    rooms,
  };
}

export function normalizeRoomCombination(roomCombination) {
  if (!Array.isArray(roomCombination)) return [];
  return roomCombination.map((entry) => {
    const ids = entry?.roomId ?? entry?.RoomId ?? [];
    return {
      ...entry,
      roomId: (Array.isArray(ids) ? ids : [ids]).filter(Boolean).map(String),
    };
  });
}

export function getCombinationContext(roomCombination, requestedRoomCount) {
  const combos = normalizeRoomCombination(roomCombination);
  if (!combos.length) {
    return { mode: "none", pool: new Set(), combos: [] };
  }

  const pool = new Set();
  let maxEntryLen = 0;
  combos.forEach((c) => {
    (c.roomId || []).forEach((id) => pool.add(String(id)));
    maxEntryLen = Math.max(maxEntryLen, c.roomId?.length || 0);
  });

  if (requestedRoomCount > 1 && maxEntryLen > requestedRoomCount) {
    return { mode: "pool", pool, combos };
  }

  return { mode: "fixed_rows", pool, combos };
}

export function detectRoomSelectionMode(
  normalizedOffers,
  requestedRoomCount,
  roomCombination
) {
  if (requestedRoomCount <= 1) return "single";
  if (!Array.isArray(normalizedOffers) || normalizedOffers.length === 0) {
    return "single";
  }

  const hasBundled = normalizedOffers.some(
    (o) => getOfferPhysicalRoomCount(o) === requestedRoomCount
  );
  if (hasBundled && !normalizedOffers.some((o) => getOfferPhysicalRoomCount(o) === 1)) {
    return "bundled";
  }

  const allSingleRoomOffers = normalizedOffers.every(
    (o) => getOfferPhysicalRoomCount(o) === 1
  );
  const comboCtx = getCombinationContext(roomCombination, requestedRoomCount);

  if (
    allSingleRoomOffers &&
    requestedRoomCount > 1 &&
    comboCtx.mode === "pool" &&
    comboCtx.pool.size >= requestedRoomCount
  ) {
    return "combinatorial";
  }

  if (hasBundled) return "bundled";
  return "single";
}

export function getOfferRoomIds(offer) {
  return (offer?.rooms ?? []).map((r) => String(r.roomId)).filter(Boolean);
}

export function offerMatchesGuestSearch(offer, requestedRoomCount, roomCombination) {
  const offerCount = getOfferPhysicalRoomCount(offer);
  if (requestedRoomCount <= 0) return true;

  if (requestedRoomCount === 1) {
    return offerCount === 1;
  }

  const comboCtx = getCombinationContext(roomCombination, requestedRoomCount);
  const offerRoomIds = getOfferRoomIds(offer);

  if (offerCount === requestedRoomCount) {
    if (!comboCtx.combos.length || offerRoomIds.length === 0) return true;
    return comboCtx.combos.some((combo) => {
      const comboIds = combo.roomId ?? [];
      if (comboIds.length === requestedRoomCount) {
        const sortedCombo = [...comboIds].sort().join(",");
        const sortedOffer = [...offerRoomIds].sort().join(",");
        return sortedCombo === sortedOffer;
      }
      if (comboIds.length > requestedRoomCount) {
        return offerRoomIds.every((id) => comboIds.includes(id));
      }
      return comboIds.every((id) => offerRoomIds.includes(id));
    });
  }

  if (offerCount === 1 && offerRoomIds.length > 0) {
    if (comboCtx.mode === "pool") {
      return offerRoomIds.every((id) => comboCtx.pool.has(id));
    }
    if (comboCtx.mode === "fixed_rows" && comboCtx.pool.size > 0) {
      return offerRoomIds.every((id) => comboCtx.pool.has(id));
    }
    return false;
  }

  return false;
}

export function filterOffersForGuestSearch(rateOffers, requestedRoomCount, roomCombination) {
  if (!Array.isArray(rateOffers)) return [];
  return rateOffers.filter((o) =>
    offerMatchesGuestSearch(o, requestedRoomCount, roomCombination)
  );
}

export function rateOffersToDisplayList(rateOffers) {
  return (rateOffers || []).map((raw, index) => {
    const offer = normalizeRateOffer(raw, index);
    const rooms = offer.rooms || [];
    const primary = rooms[0] || {};
    const parsedPrimary = parseRepeatedRoomName(primary.roomName);

    const effectiveRoomCount = Math.max(
      offer.noOfRooms || 1,
      rooms.length || 1,
      rooms.length <= 1 ? parsedPrimary.repeatCount : 1
    );

    let displayName = parsedPrimary.name || "Standard Room";
    if (effectiveRoomCount > 1) {
      if (rooms.length > 1) {
        const counts = new Map();
        rooms.forEach((r) => {
          const { name } = parseRepeatedRoomName(r.roomName);
          if (name) counts.set(name, (counts.get(name) || 0) + 1);
        });
        if (counts.size === 1) {
          const [[onlyName]] = [...counts.entries()];
          displayName = `${effectiveRoomCount} x ${onlyName}`;
        } else if (counts.size > 1) {
          displayName = [...counts.entries()]
            .map(([name, cnt]) => (cnt > 1 ? `${cnt} x ${name}` : name))
            .join(" + ");
        } else {
          displayName = `${effectiveRoomCount} Rooms Combo`;
        }
      } else {
        displayName = `${effectiveRoomCount} x ${parsedPrimary.name}`;
      }
    }

    const images = [];
    rooms.forEach((r) => {
      (r.roomImageList || []).forEach((img) => {
        if (img && !images.includes(img)) images.push(img);
      });
    });

    const summedAdults =
      rooms.length > 1
        ? rooms.reduce((sum, r) => sum + num(r.maxAdult, 0), 0)
        : num(primary.maxAdult, 0) * effectiveRoomCount;

    const summedChildren =
      rooms.length > 1
        ? rooms.reduce((sum, r) => sum + num(r.minChildren, 0), 0)
        : num(primary.minChildren, 0) * effectiveRoomCount;

    const ratePlan = offer.ratePlan;
    const cleanDesc = parseRepeatedRoomName(
      primary.roomDesc || rooms.map((r) => r.roomDesc).filter(Boolean).join(" · ")
    ).name;

    return {
      roomId: primary.roomId || offer.offerKey,
      roomTypeId: primary.roomTypeId || "",
      roomName: displayName,
      roomDesc: cleanDesc && cleanDesc !== parsedPrimary.name ? cleanDesc : "",
      roomImageList: images.length ? images : primary.roomImageList || [],
      maxAdult: summedAdults || num(primary.maxAdult, 0),
      minChildren: summedChildren,
      offerKey: offer.offerKey,
      noOfRooms: effectiveRoomCount,
      ratePlans: ratePlan ? [ratePlan] : [],
      _rateOffer: { ...offer, noOfRooms: effectiveRoomCount },
    };
  });
}

export function parseHotelRoomsResponse(res, { requestedRoomCount = 1 } = {}) {
  const payload = extractHotelRoomsPayload(res);
  const apiError = getHotelRoomsErrorMessage(res);

  const emptyResult = (sessionExtras = {}) => ({
    session: {
      roomsId: "",
      traceId: res?.traceId ?? "",
      roomCombination: [],
      warningsMessage: [],
      ...sessionExtras,
    },
    rateOffers: [],
    roomList: [],
    selectionMode: "single",
    combinationContext: getCombinationContext([], requestedRoomCount),
    errorMessage:
      apiError ||
      "Hotel rooms response is missing rateOffers. Please search again or try another hotel.",
  });

  if (!payload) {
    return emptyResult();
  }

  const session = {
    roomsId: payload.roomsId ?? payload.roomsID ?? res?.roomsId ?? "",
    traceId: payload.traceId ?? res?.traceId ?? "",
    roomCombination: normalizeRoomCombination(
      payload.roomCombination ?? payload.RoomCombination
    ),
    warningsMessage: payload.warningsMessage ?? res?.warningsMessage ?? [],
    hotelCode: payload.hotelCode ?? "",
    hotelName: payload.hotelName ?? "",
    starRating: payload.starRating,
    address: payload.address,
    hotelFacility: payload.hotelFacility,
    reservationPolicy: payload.reservationPolicy,
    description: payload.description,
    images: payload.images,
    latitude: payload.latitude,
    longitude: payload.longitude,
    currencyISOCode: payload.currencyISOCode ?? res?.currencyISOCode,
    guestRequiredFields: payload.guestRequiredFields,
    fixedFormat: payload.fixedFormat,
    isFlightDetailsMandatory: payload.isFlightDetailsMandatory,
  };

  const rawOffers = payload.rateOffers ?? payload.RateOffers ?? [];
  if (!Array.isArray(rawOffers) || rawOffers.length === 0) {
    return emptyResult(session);
  }

  const normalizedAll = rawOffers.map((o, i) => normalizeRateOffer(o, i));
  const rateOffers = filterOffersForGuestSearch(
    normalizedAll,
    requestedRoomCount,
    session.roomCombination
  );
  const selectionMode = detectRoomSelectionMode(
    rateOffers,
    requestedRoomCount,
    session.roomCombination
  );
  const roomList = rateOffersToDisplayList(rateOffers);

  return {
    session,
    rateOffers,
    roomList,
    selectionMode,
    combinationContext: getCombinationContext(
      session.roomCombination,
      requestedRoomCount
    ),
    errorMessage: apiError,
  };
}

function guestRowAdults(row = {}) {
  return num(row.noOfAdults ?? row.adults ?? row.adultCount, 0);
}

function guestRowChildren(row = {}) {
  return num(row.noOfChilds ?? row.children ?? row.childCount, 0);
}

export function validateCombinatorialGuestCapacity(selectedOffers, roomGuests) {
  const guests = Array.isArray(roomGuests) ? roomGuests : [];
  const offers = Array.isArray(selectedOffers) ? selectedOffers : [];
  const roomCount = Math.max(1, guests.length);

  if (offers.length !== roomCount) {
    return {
      ok: false,
      reason: `Select ${roomCount} room rate(s) to match your ${roomCount}-room search.`,
    };
  }

  const requiredAdults = guests.reduce((s, g) => s + guestRowAdults(g), 0);
  const requiredChildren = guests.reduce((s, g) => s + guestRowChildren(g), 0);

  const maxAdults = offers.reduce((s, o) => {
    const room = o?.rooms?.[0] || {};
    return s + num(room.maxAdult ?? room.adultCount, 0);
  }, 0);
  const maxChildren = offers.reduce((s, o) => {
    const room = o?.rooms?.[0] || {};
    return s + num(room.minChildren ?? room.childCount ?? room.maxChildren, 0);
  }, 0);

  if (maxAdults > 0 && maxAdults < requiredAdults) {
    return {
      ok: false,
      reason: `Selected rooms accommodate up to ${maxAdults} adult(s), but your search has ${requiredAdults} adult(s). Choose different room rates.`,
    };
  }
  if (requiredChildren > 0 && maxChildren > 0 && maxChildren < requiredChildren) {
    return {
      ok: false,
      reason: `Selected rooms cannot accommodate ${requiredChildren} child guest(s). Choose different room rates.`,
    };
  }

  return { ok: true };
}

export function buildCheckoutSelectionFromDisplayCards(displayCards, session, roomGuests = []) {
  const cards = (displayCards || []).filter(Boolean);
  if (!cards.length) {
    return { ok: false, reason: "No room rates selected." };
  }

  const offers = [];
  const failures = [];
  cards.forEach((card) => {
    const built = buildCheckoutSelectionFromDisplayCard(card, session);
    if (built.ok) offers.push(built.offer);
    else failures.push(built.reason);
  });

  if (failures.length) {
    return { ok: false, reason: failures[0] };
  }

  const roomIds = offers.map((o) => getOfferRoomIds(o)[0]).filter(Boolean);
  const uniqueIds = new Set(roomIds);
  if (uniqueIds.size !== roomIds.length) {
    return {
      ok: false,
      reason: "Each selected room rate must be for a different room option.",
    };
  }

  const guestCheck = validateCombinatorialGuestCapacity(offers, roomGuests);
  if (!guestCheck.ok) {
    return guestCheck;
  }

  const suppliers = [
    ...new Set(
      offers
        .map((o) => o?.ratePlan?.supplierParameter || "")
        .filter(Boolean)
    ),
  ];
  if (suppliers.length > 1) {
    return {
      ok: false,
      reason: "Selected room rates must share the same supplier session.",
    };
  }

  const selectedRooms = offers.flatMap((o) => buildSelectedRoomsSummary(o, session));

  return {
    ok: true,
    offer: offers[0],
    selectedRateOffers: offers,
    selectedRooms,
    roomsId: session.roomsId,
    supplierParameter: suppliers[0] || "",
    ratePlansQuery: prepareCheckoutRatePlansQuery(offers),
  };
}

export function getDisplayListMinPrice(roomList) {
  let min = Infinity;
  (roomList || []).forEach((card) => {
    (card.ratePlans || []).forEach((rp) => {
      const p = num(rp?.price?.total, 0);
      if (p > 0 && p < min) min = p;
    });
  });
  return min === Infinity ? 0 : min;
}

export function buildSelectedRoomsSummary(offer, session) {
  if (!offer?.ratePlan) return [];
  const rp = offer.ratePlan;
  const rooms = offer.rooms || [];
  const primary = rooms[0] || {};
  const images = [];
  rooms.forEach((r) => {
    (r.roomImageList || []).forEach((img) => {
      if (img && !images.includes(img)) images.push(img);
    });
  });

  return [
    {
      roomId: primary.roomId,
      ratePlanId: rp.ratePlanId,
      roomsId: session.roomsId ?? "",
      roomName: rooms.map((r) => r.roomName).filter(Boolean).join(" + ") || primary.roomName,
      roomImages: images,
      price: rp.price,
      refundable: rp.refundable,
      cancellationPolicy: rp.cancellationPolicy,
      lastCancellationDate: rp.lastCancellationDate,
      supplierParameter: rp.supplierParameter || "",
      mealPlan: rp.ratePlanName || rp.mealPlan || "",
      inclusions: rp.inclusions || [],
      noOfRooms: offer.noOfRooms,
      physicalRooms: rooms,
    },
  ];
}

export function prepareCheckoutRatePlansQuery(selectedOffers) {
  const list = Array.isArray(selectedOffers) ? selectedOffers : [selectedOffers];
  return list
    .map((o) => {
      const id = o?.ratePlan?.ratePlanId;
      return id ? { ratePlanId: id } : null;
    })
    .filter(Boolean);
}

export function buildCheckoutSelectionFromDisplayCard(displayCard, session) {
  const offer = displayCard?._rateOffer ?? null;

  if (!offer?.ratePlan?.ratePlanId) {
    return { ok: false, reason: "Missing rate plan on selected offer." };
  }

  const supplierForPrice =
    offer.ratePlan.supplierParameter ||
    offer.ratePlan.supplierParamter ||
    session?.supplierParameter ||
    "";

  if (!supplierForPrice) {
    return { ok: false, reason: "Missing supplier parameter for selected rate." };
  }

  if (!session.roomsId) {
    return { ok: false, reason: "Missing rooms session id. Please search again." };
  }

  return {
    ok: true,
    offer,
    selectedRateOffers: [offer],
    selectedRooms: buildSelectedRoomsSummary(offer, session),
    roomsId: session.roomsId,
    supplierParameter: supplierForPrice,
    ratePlansQuery: prepareCheckoutRatePlansQuery([offer]),
  };
}
