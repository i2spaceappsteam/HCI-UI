/**
 * Normalizes room guest payloads for Hotel/HotelSearch (backend contract).
 */
export function normalizeRoomGuestsForSearch(roomGuests) {
  if (!Array.isArray(roomGuests)) return [];
  return roomGuests.map((room) => {
    const rawAges = room.childAge ?? [];
    const childAge = (Array.isArray(rawAges) ? rawAges : [])
      .filter((age) => age !== null && age !== undefined && String(age).trim() !== "")
      .map((age) => String(age));

    return {
      noOfAdults: Number(room.noOfAdults ?? 1),
      noOfChilds: Number(room.noOfChilds ?? 0),
      childAge,
    };
  });
}

/** Hotel-level supplier from Search API only (`hotels[].supplierParameter`). */
export function getHotelSearchSupplierParameter(hotel = {}) {
  const raw =
    hotel.supplierParameter ??
    hotel.SupplierParameter ??
    "";
  return typeof raw === "string" ? raw.trim() : "";
}

function numSearch(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function boolSearch(val, fallback = false) {
  if (val === undefined || val === null) return fallback;
  return Boolean(val);
}

/**
 * Minimal Search API hotel row → listing view-model (no rateOffers).
 */
export function mapHotelSearchResultForListing(hotel, { traceId, currencyISOCode } = {}) {
  const hotelMinPrice = numSearch(
    hotel.hotelMinPrice ?? hotel.HotelMinPrice,
    0
  );

  return {
    hotelCode: String(hotel.hotelCode ?? hotel.HotelCode ?? ""),
    hotelName: hotel.hotelName ?? hotel.HotelName ?? "",
    hotelMinPrice,
    hotelPublishPrice: hotelMinPrice,
    serviceTax: numSearch(hotel.serviceTax ?? hotel.ServiceTax, 0),
    extraGuestCharge: numSearch(
      hotel.extraGuestCharge ?? hotel.ExtraGuestCharge,
      0
    ),
    isFlightDetailsMandatory: boolSearch(
      hotel.isFlightDetailsMandatory ?? hotel.IsFlightDetailsMandatory
    ),
    isRefundable: boolSearch(hotel.isRefundable ?? hotel.IsRefundable),
    isAmendmentAllowed: boolSearch(
      hotel.isAmendmentAllowed ?? hotel.IsAmendmentAllowed
    ),
    supplierParameter: getHotelSearchSupplierParameter(hotel),
    starRating: numSearch(hotel.starRating ?? hotel.StarRating, 0),
    traceId: traceId || hotel.traceId || hotel.TraceId || "",
    currencyISOCode:
      currencyISOCode || hotel.currencyISOCode || hotel.CurrencyISOCode || "",
    isPriceAvailable: hotelMinPrice > 0,
    isVisible: true,
  };
}

export function getHotelSearchErrorMessage(res) {
  if (!res?.errors?.length) return null;
  const meaningful = res.errors.filter(
    (e) => e?.errorCode || e?.errorDetail || e?.errorMessage
  );
  if (!meaningful.length) return null;
  return meaningful
    .map((e) => e.errorDetail || e.errorMessage || e.errorCode)
    .join(" ");
}

export function hasBlockingSearchErrors(res) {
  const msg = getHotelSearchErrorMessage(res);
  if (!msg) return false;
  const hotels = res?.hotels || res?.data?.hotels || [];
  return hotels.length === 0;
}

/** Preserves full autocomplete city string from listing URL when available. */
export function resolveHotelCityCodeForDetail(urlParams = {}, searchHotelReq = {}) {
  if (
    typeof urlParams?.hotelCityCode === "string" &&
    urlParams.hotelCityCode.includes("cityId=")
  ) {
    return urlParams.hotelCityCode;
  }
  return (
    searchHotelReq?.hotelCityCode ||
    urlParams?.hotelCityCode ||
    searchHotelReq?.cityId ||
    ""
  );
}

export function serializeRoomGuestsForDetailUrl(roomGuests) {
  if (!roomGuests) return "";
  if (typeof roomGuests === "string") return roomGuests;
  try {
    return JSON.stringify(roomGuests);
  } catch {
    return "";
  }
}