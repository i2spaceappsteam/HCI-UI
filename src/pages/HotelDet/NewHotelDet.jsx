import React, { useState, useRef, useEffect, useMemo } from "react";
import { Button, Card, Col, Skeleton, Rate, Row, message, Modal, Radio, Select, Tag, Tooltip } from "antd";
import { useNavigate } from "react-router";
import parse from "html-react-parser";
import moment from "moment";
import { useSelector, useDispatch } from "react-redux";
import { setSelectedHotelInfo } from "../../store/slices/hotelSlice";
import Slider from "react-slick";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import ImagesLightbox from "../../components/ImagesLightbox/ImagesLightbox";
import Apiclient1 from "../../Helpers/Apiclient1";
import ApiClient from "../../Helpers/ApiClient";
import queryString from "query-string";
import { normalizeRoomGuestsForSearch, extractCityId } from "../../Helpers/hotelSearchHelpers";
import {
    parseHotelRoomsResponse,
    getDisplayListMinPrice,
    buildCheckoutSelectionFromDisplayCard,
    buildCheckoutSelectionFromDisplayCards,
    getOfferPhysicalRoomCount,
} from "../../Helpers/hotelRateOfferMapper";
import HotelCardImage from "./HotelCardImage";
import {
    EnvironmentOutlined,
    StarFilled,
    StarTwoTone,
    ArrowLeftOutlined,
    CheckOutlined,
    CalendarOutlined,
    UserOutlined,
    AppstoreOutlined,
    InfoCircleOutlined,
    CheckCircleFilled,
    SafetyCertificateOutlined,
    CoffeeOutlined,
    CompassOutlined,
    FileTextOutlined
} from "@ant-design/icons";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import "./NewHotelDet.scss";

const { Option } = Select;
const ImBUrl = import.meta.env.VITE_Image_URL;

const HotelDet = () => {
    const history = useNavigate();
    const dispatch = useDispatch();
    const user = useSelector((state) => state.auth.user);

    const [filteredRooms, setFilteredRooms] = useState([]);
    const [selectedOptions, setSelectedOptions] = useState([]);
    const [hotelDetailsRespObj, setHotelDetailsRespObj] = useState({});
    const [selectedMealPlan, setSelectedMealPlan] = useState([]);
    const [loading, setLoading] = useState(true);
    const [roomsDetails, setRoomsDetails] = useState({
        roomList: [],
        rateOffers: [],
        roomCombination: [],
        type: "",
        requestedRoomCount: 1,
        selectionMode: "single",
    });
    const [combinatorialSelection, setCombinatorialSelection] = useState([]);
    const [showcancellationModal, setShowCancellationModal] = useState(false);
    const [roomsData, setRoomsData] = useState(null);
    const [inclusiondata, setinclusiondata] = useState([]);
    const [cancellationInfo, setCancellationInfo] = useState([]);
    const [isinclusionvisible, setisinclusionvisible] = useState(false);
    const [activeTab, setActiveTab] = useState("rooms");
    const [defaultProps, setDefaultProps] = useState({
        center: {
            address: "",
            lat: 17.42159,
            lng: 78.33752,
        },
        zoom: 13,
        mapVisible: true,
    });

    const roomsSectionRef = useRef(null);

    useEffect(() => {
        fetchHotelDetails();
    }, []);

    const fetchHotelDetails = () => {
        const p = queryString.parse(window.location.search);
        const paramsObj = {
            traceId: p.traceId || "",
            hotelCode: p.hotelId || p.hotelCode || "",
            checkInDate: p.checkInDate || "",
            checkOutDate: p.checkOutDate || "",
            hotelCityCode: p.hotelCityCode || "",
            roomGuests: p.roomGuests || "",
            nationality: p.nationality || "IN",
            supplierParameter: p.supplierParameter || "",
            currency: p.currency || "INR",
        };
        fetchHotelRooms(paramsObj);
        fetchStaticHotelDetails(paramsObj);
    };

    const fetchStaticHotelDetails = (params) => {
        const staticReqObj = {
            traceId: params.traceId || "",
            cityId: extractCityId(params.hotelCityCode) || "",
            // countryCode: params.nationality || "IN",
            countryCode: "",
            hotelId: params.hotelCode || "",
            detailLevel: "high"
        };

        const processStaticHotel = (matchedStatic) => {
            if (!matchedStatic) return;

            const mapping = matchedStatic.mappingHotelDetails?.[0] || {};
            const staticImages =
                (matchedStatic.images?.length > 0 ? matchedStatic.images : null) ||
                (matchedStatic.imageList?.length > 0 ? matchedStatic.imageList : null) ||
                (mapping.images?.length > 0 ? mapping.images : null) ||
                [];

            const staticFacilities =
                (matchedStatic.facilities?.length > 0 ? matchedStatic.facilities : null) ||
                (matchedStatic.hotelFacility?.length > 0 ? matchedStatic.hotelFacility : null) ||
                (matchedStatic.hotelFacilities?.length > 0 ? matchedStatic.hotelFacilities : null) ||
                (mapping.hotelFacility?.length > 0 ? mapping.hotelFacility : null) ||
                [];

            const staticDesc =
                matchedStatic.description ||
                matchedStatic.hotelDescription ||
                (typeof matchedStatic.hotelContent === "string" ? matchedStatic.hotelContent : matchedStatic.hotelContent?.description) ||
                mapping.hotelContent ||
                "";

            const addrArr = matchedStatic.addresses;
            const staticAddress =
                (Array.isArray(addrArr) && addrArr.length > 0)
                    ? (addrArr[0].address || addrArr[0].Address || "")
                    : (addrArr?.address || matchedStatic.address || matchedStatic.hotelAddress || mapping.addresses?.[0]?.address || mapping.addresses?.address || "");

            const staticLat = matchedStatic.latitude || matchedStatic.lat || matchedStatic.Latitude || mapping.latitude;
            const staticLng = matchedStatic.longitude || matchedStatic.lng || matchedStatic.Longitude || mapping.longitude;
            const staticRating = matchedStatic.starRating || matchedStatic.StarRating || matchedStatic.rating || mapping.starRating;
            const staticName = matchedStatic.hotelName || matchedStatic.HotelName || matchedStatic.propertyName || matchedStatic.PropertyName;

            setHotelDetailsRespObj((prev) => {
                const updated = { ...prev };
                if (staticImages.length > 0) updated.images = staticImages;
                if (staticFacilities.length > 0 && (!updated.hotelFacility || updated.hotelFacility.length === 0)) {
                    updated.hotelFacility = staticFacilities;
                }
                if (staticDesc && !updated.description) updated.description = staticDesc;
                if (staticAddress && (!updated.addresses || !updated.addresses.address)) {
                    updated.addresses = { address: staticAddress };
                }
                if (staticName && !updated.hotelName) updated.hotelName = staticName;
                if (staticRating && !updated.starRating) updated.starRating = staticRating;
                if (staticLat) updated.latitude = staticLat;
                if (staticLng) updated.longitude = staticLng;
                return updated;
            });

            if (staticLat && staticLng) {
                setDefaultProps((prev) => ({
                    ...prev,
                    center: {
                        address: staticAddress || prev.center.address,
                        lat: parseFloat(staticLat),
                        lng: parseFloat(staticLng),
                    },
                    mapVisible: true,
                }));
            }
        };

        Apiclient1.post("StaticData/GetHotelDetails", staticReqObj)
            .then((staticRes) => {
                const rawStaticHotels = staticRes?.hotelDetails || staticRes?.data?.hotelDetails || [];
                const matchedStatic = Array.isArray(rawStaticHotels)
                    ? rawStaticHotels.find((h) => String(h.hotelCode || h.hotelId) === String(params.hotelCode)) || rawStaticHotels[0]
                    : rawStaticHotels;
                if (matchedStatic) processStaticHotel(matchedStatic);
            })
            .catch(() => { });
    };

    const fetchHotelRooms = (params) => {
        let parsedGuests = [];
        try {
            if (params.roomGuests) {
                parsedGuests = typeof params.roomGuests === "string" ? JSON.parse(params.roomGuests) : params.roomGuests;
            }
        } catch {
            parsedGuests = [];
        }

        const normalizedGuests = normalizeRoomGuestsForSearch(parsedGuests);
        const requestedRoomCount = Math.max(1, normalizedGuests.length || parsedGuests.length || 1);

        const reqObj = {
            traceId: params.traceId || "",
            hotelCode: params.hotelCode,
            checkInDate: params.checkInDate,
            checkOutDate: params.checkOutDate,
            hotelCityCode: extractCityId(params.hotelCityCode),
            roomGuests: normalizedGuests,
            nationality: params.nationality || "IN",
            currency: params.currency || "INR",
        };
        const searchSupplier =
            typeof params.supplierParameter === "string"
                ? params.supplierParameter.trim()
                : "";
        if (searchSupplier) {
            reqObj.supplierParameter = searchSupplier;
        }

        setCombinatorialSelection([]);

        Apiclient1.post("Hotel/HotelRooms", reqObj)
            .then((res) => {
                const parsed = parseHotelRoomsResponse(res, { requestedRoomCount });
                const { session, roomList, rateOffers, errorMessage, selectionMode } = parsed;

                setHotelDetailsRespObj((prev) => ({
                    ...prev,
                    traceId: params.traceId || session.traceId || prev.traceId,
                }));

                if (errorMessage && roomList.length === 0) {
                    message.error(errorMessage, 5);
                } else if (errorMessage) {
                    message.warning(errorMessage, 4);
                }

                const warnings = session.warningsMessage;
                if (Array.isArray(warnings) && warnings.length > 0) {
                    message.warning(warnings.join(" "), 5);
                }

                setRoomsDetails({
                    ...session,
                    roomList,
                    rateOffers,
                    requestedRoomCount,
                    selectionMode: selectionMode || "single",
                    type: session.fixedFormat || "",
                });
                setFilteredRooms(roomList);

                setHotelDetailsRespObj((prev) => {
                    const updated = { ...prev };
                    if (session.hotelName && !updated.hotelName) updated.hotelName = session.hotelName;
                    if (session.starRating && !updated.starRating) updated.starRating = session.starRating;
                    if (session.address && (!updated.addresses || !updated.addresses.address)) {
                        updated.addresses = { address: session.address };
                    }
                    if (session.hotelFacility?.length > 0 && (!updated.hotelFacility || updated.hotelFacility.length === 0)) {
                        updated.hotelFacility = session.hotelFacility;
                    }
                    if (session.roomsId) updated.roomsId = session.roomsId;
                    if (session.traceId) updated.traceId = session.traceId;
                    if (session.reservationPolicy) updated.reservationPolicy = session.reservationPolicy;
                    if (session.hotelCode) updated.hotelCode = session.hotelCode;
                    if (session.description && !updated.description) updated.description = session.description;
                    if (session.images?.length > 0 && (!updated.images || updated.images.length === 0)) {
                        updated.images = session.images;
                    }
                    if (session.latitude) updated.latitude = session.latitude;
                    if (session.longitude) updated.longitude = session.longitude;
                    updated.roomCombination = session.roomCombination;
                    return updated;
                });

                if (roomList.length === 0 && !errorMessage) {
                    const comboCtx = parsed.combinationContext;
                    const poolTooSmall =
                        requestedRoomCount > 1 &&
                        comboCtx?.mode === "pool" &&
                        comboCtx.pool?.size > 0 &&
                        comboCtx.pool.size < requestedRoomCount;
                    message.info(
                        poolTooSmall
                            ? "This hotel cannot book the requested number of rooms from the returned room combinations."
                            : "No rooms available for this hotel with your search criteria.",
                        5
                    );
                }

                setLoading(false);
            })
            .catch((err) => {
                console.error("HotelRooms error:", err);
                message.error(err?.message || "Failed to load hotel rooms.");
                setLoading(false);
            });
    };

    const isCombinatorialSelection = () =>
        roomsDetails?.selectionMode === "combinatorial";

    const toggleCombinatorialCard = (displayCard) => {
        const key = displayCard?.offerKey || displayCard?.roomId;
        const requested = roomsDetails?.requestedRoomCount || 1;
        setCombinatorialSelection((prev) => {
            const exists = prev.some(
                (c) => (c?.offerKey || c?.roomId) === key
            );
            if (exists) {
                return prev.filter((c) => (c?.offerKey || c?.roomId) !== key);
            }
            if (prev.length >= requested) {
                message.warning(`You can select up to ${requested} room rate(s) for this search.`, 4);
                return prev;
            }
            return [...prev, displayCard];
        });
    };

    const handleCombinatorialCheckout = () => {
        const requested = roomsDetails?.requestedRoomCount || 1;
        if (combinatorialSelection.length !== requested) {
            message.error(`Select ${requested} room rate(s) before continuing.`, 5);
            return;
        }
        const session = {
            roomsId: hotelDetailsRespObj?.roomsId || roomsDetails?.roomsId || "",
        };
        let roomGuestsParsed = [];
        try {
            const p = queryString.parse(window.location.search);
            roomGuestsParsed =
                typeof p.roomGuests === "string"
                    ? JSON.parse(p.roomGuests)
                    : p.roomGuests || [];
        } catch {
            roomGuestsParsed = [];
        }
        const selection = buildCheckoutSelectionFromDisplayCards(
            combinatorialSelection,
            session,
            normalizeRoomGuestsForSearch(roomGuestsParsed)
        );
        if (!selection.ok) {
            message.error(selection.reason, 6);
            return;
        }
        navigateToCheckout(selection);
    };

    const handleBookOffer = (displayCard) => {
        if (isCombinatorialSelection()) {
            toggleCombinatorialCard(displayCard);
            return;
        }

        const session = {
            roomsId: hotelDetailsRespObj?.roomsId || roomsDetails?.roomsId || "",
            supplierParameter:
                hotelDetailsRespObj?.supplierParameter ||
                hotelDetailsRespObj?.supplierParamter ||
                "",
        };
        const selection = buildCheckoutSelectionFromDisplayCard(displayCard, session);
        if (!selection.ok) {
            message.error(selection.reason, 5);
            return;
        }
        const requested = roomsDetails?.requestedRoomCount || 1;
        const offerCount = Math.max(
            getOfferPhysicalRoomCount(selection.offer),
            Number(displayCard?.noOfRooms || 0)
        );
        if (roomsDetails?.selectionMode === "bundled" && offerCount !== requested) {
            message.error(
                `This rate covers ${offerCount} room(s), but your search requires ${requested} room(s). Please choose a matching offer.`,
                6
            );
            return;
        }
        navigateToCheckout(selection);
    };

    const isCardCombinatorialSelected = (displayCard) =>
        combinatorialSelection.some(
            (c) =>
                (c?.offerKey || c?.roomId) ===
                (displayCard?.offerKey || displayCard?.roomId)
        );

    const navigateToCheckout = (payload) => {
        const hotelDetSearchParams = queryString.parse(window.location.search);

        if (!payload?.ok) {
            message.error("Please select a valid Room & Rate Plan", 3);
            return;
        }

        const roomsList = payload.selectedRooms || [];
        const ratePlans = payload.ratePlansQuery || [];
        const selectedRateOffers = payload.selectedRateOffers || [];
        let roomsIdVal = payload.roomsId || "";
        let supplierParameterVal = payload.supplierParameter || "";

        if (roomsList.length > 0 && ratePlans.length > 0) {
            if (!roomsIdVal) {
                roomsIdVal =
                    hotelDetailsRespObj?.roomsId ||
                    hotelDetSearchParams?.roomsId ||
                    "";
            }
            const traceIdVal = hotelDetSearchParams?.traceId || hotelDetailsRespObj?.traceId || "";

            const hotelCodeVal =
                hotelDetSearchParams?.hotelCode ||
                hotelDetailsRespObj?.hotelCode ||
                "";

            const hotelAddr =
                (Array.isArray(hotelDetailsRespObj?.addresses) && hotelDetailsRespObj.addresses[0]?.address) ||
                hotelDetailsRespObj?.addresses?.address ||
                hotelDetailsRespObj?.address ||
                hotelDetailsRespObj?.hotelAddress ||
                "";

            let roomGuestsParam = hotelDetSearchParams?.roomGuests || "";
            if (!roomGuestsParam) {
                try {
                    const savedSearch = localStorage.getItem("HotelSearchBar");
                    if (savedSearch) {
                        const parsedSaved = JSON.parse(savedSearch);
                        if (parsedSaved?.roomGuests) {
                            roomGuestsParam = typeof parsedSaved.roomGuests === "string" ? parsedSaved.roomGuests : JSON.stringify(parsedSaved.roomGuests);
                        }
                    }
                } catch { }
            }

            let checkInParam =
                hotelDetSearchParams?.checkInDate ||
                hotelDetSearchParams?.checkIn ||
                hotelDetailsRespObj?.request?.checkInDate ||
                hotelDetailsRespObj?.checkInDate ||
                "";
            let checkOutParam =
                hotelDetSearchParams?.checkOutDate ||
                hotelDetSearchParams?.checkOut ||
                hotelDetailsRespObj?.request?.checkOutDate ||
                hotelDetailsRespObj?.checkOutDate ||
                "";

            if (!checkInParam || !checkOutParam) {
                try {
                    const savedSearch = localStorage.getItem("HotelSearchBar");
                    if (savedSearch) {
                        const parsedSaved = JSON.parse(savedSearch);
                        if (!checkInParam) checkInParam = parsedSaved?.checkInDate || parsedSaved?.checkIn || "";
                        if (!checkOutParam) checkOutParam = parsedSaved?.checkOutDate || parsedSaved?.checkOut || "";
                    }
                } catch { }
            }

            // Persist hotel and room images and info in Redux store
            const selectedHotelInfoToStore = {
                ...hotelDetailsRespObj,
                hotelCode: hotelCodeVal,
                hotelName: hotelDetailsRespObj?.hotelName || "",
                starRating: hotelDetailsRespObj?.starRating || 0,
                hotelAddress: hotelAddr,
                address: hotelAddr,
                images: hotelDetailsRespObj?.images || [],
                selectedRooms: roomsList,
                selectedRateOffers,
                roomsId: roomsIdVal,
                supplierParameter: supplierParameterVal,
                roomImages: roomsList[0]?.roomImages || hotelDetailsRespObj?.images || [],
                roomGuests: roomGuestsParam,
                checkInDate: checkInParam,
                checkOutDate: checkOutParam,
            };

            dispatch(setSelectedHotelInfo(selectedHotelInfoToStore));

            let queryObj = {
                traceId: traceIdVal,
                hotelCode: hotelCodeVal,
                roomsId: roomsIdVal,
                supplierParameter: supplierParameterVal,
                ratePlans: JSON.stringify(ratePlans),
                checkInDate: checkInParam,
                checkOutDate: checkOutParam,
                roomGuests: roomGuestsParam,
                nationality: hotelDetSearchParams?.nationality || "IN",
                currency: hotelDetSearchParams?.currency || roomsDetails?.currencyISOCode || "INR",
            };

            const query = queryString.stringify(queryObj);
            history("/hotels/checkout?" + query);
            return;
        }
        message.error("Please select a valid Room & Rate Plan", 3);
    };

    const handleMealPlanSelection = (values) => {
        setSelectedOptions(values);
        setSelectedMealPlan(values);
    };

    const roomHasMeal = (room, keywords) =>
        room?.ratePlans?.some(rp =>
            keywords.some(kw => {
                const meal = (rp.mealPlan || "").toLowerCase();
                const name = (rp.ratePlanName || "").toLowerCase();
                const kwl = kw.toLowerCase();
                return meal.includes(kwl) || name.includes(kwl);
            })
        );
    const roomIsRefundable = (room) =>
        room?.ratePlans?.some(rp => rp.refundable === true);

    const DATE_FORMATS = [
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

    const parseRuleDateMoment = (dateStr) => {
        if (!dateStr || typeof dateStr !== "string") return null;
        const clean = dateStr.trim();
        if (clean.startsWith("0001") || clean.startsWith("1900")) return null;
        const m = moment(clean, DATE_FORMATS, true);
        if (m.isValid()) return m;
        const fallback = moment(clean);
        return fallback.isValid() ? fallback : null;
    };

    const getCancellationDateDisplay = (ratePlan) => {
        const penaltyRule = ratePlan?.cancellationPolicy?.find(p => {
            const pNum = Number(String(p?.penaltyAmount ?? p?.amount ?? p?.penalty ?? 0).replace(/[^0-9.-]/g, ""));
            return pNum > 0;
        });
        const penaltyDateStr = penaltyRule?.fromDate || penaltyRule?.FromDate || penaltyRule?.from || penaltyRule?.startDate;
        if (penaltyDateStr) {
            const m = parseRuleDateMoment(penaltyDateStr);
            return m ? `Before ${m.format("DD-MM-YYYY")}` : `Before ${penaltyDateStr.split(" ")[0]}`;
        }
        if (ratePlan?.lastCancellationDate && !ratePlan.lastCancellationDate.startsWith("0001")) {
            const m = parseRuleDateMoment(ratePlan.lastCancellationDate);
            if (m) return `Before ${m.format("DD-MM-YYYY")}`;
        }
        return null;
    };

    useEffect(() => {
        const list = roomsDetails?.roomList || [];
        if (!selectedMealPlan || selectedMealPlan.length === 0) {
            setFilteredRooms(list);
            return;
        }

        const wantsBreakfast = selectedMealPlan.includes("Breakfast");
        const wantsHalfBoard = selectedMealPlan.includes("Half Board");
        const wantsFullBoard = selectedMealPlan.includes("Full Board");
        const wantsRefundable = selectedMealPlan.includes("Refundable");

        const breakfastKeys = ["breakfast", "bed and breakfast", "bb"];
        const halfKeys = ["halfboard", "half board", "half-board"];
        const fullKeys = ["fullboard", "full board", "full-board"];

        setFilteredRooms(list.filter(room => {
            const hasMeal = (
                (wantsBreakfast && roomHasMeal(room, breakfastKeys)) ||
                (wantsHalfBoard && roomHasMeal(room, halfKeys)) ||
                (wantsFullBoard && roomHasMeal(room, fullKeys))
            );
            const mealFilterActive = wantsBreakfast || wantsHalfBoard || wantsFullBoard;
            const refundableOk = !wantsRefundable || roomIsRefundable(room);
            const mealOk = !mealFilterActive || hasMeal;
            return mealOk && refundableOk;
        }));
    }, [selectedMealPlan, roomsDetails.roomList]);

    const MapComponent = ({ center, zoom }) => {
        useEffect(() => {
            const mapContainer = document.getElementById("map");
            if (!mapContainer) return;
            const map = L.map("map").setView([center.lat, center.lng], zoom);
            L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
                attribution: "&copy; OpenStreetMap contributors",
            }).addTo(map);

            const customIcon = L.icon({
                iconUrl: markerIcon,
                shadowUrl: markerShadow,
                iconSize: [25, 41],
                iconAnchor: [12, 41],
                popupAnchor: [1, -34],
                shadowSize: [41, 41],
            });

            L.marker([center.lat, center.lng], { icon: customIcon })
                .addTo(map)
                .bindPopup(hotelDetailsRespObj?.hotelName || "Hotel Location")
                .openPopup();

            return () => {
                map.remove();
            };
        }, [center, zoom]);

        return <div id="map" style={{ height: "420px", width: "100%", borderRadius: "12px" }}></div>;
    };

    const formatCancellationPenalty = (rule) => {
        if (!rule) return "Free";
        if (rule.policies && typeof rule.policies === "string") return rule.policies;

        const penalty = rule.penaltyAmount ?? rule.amount ?? rule.penalty ?? 0;
        const penaltyStr = String(penalty).trim();
        const penaltyNum = Number(penaltyStr.replace(/[^0-9.-]/g, ""));
        const chargeType = String(rule.chargeType || "").trim().toLowerCase();

        // 1. Check percentage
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

        // 2. Check nights
        if (
            chargeType.includes("night") ||
            rule.chargeType === 3 ||
            rule.chargeType === "3"
        ) {
            return `${penaltyNum} Night${penaltyNum > 1 ? "s" : ""}`;
        }

        // 3. Check fixed amount / currency
        if (
            chargeType.includes("amount") ||
            chargeType.includes("fixed") ||
            chargeType.includes("inr") ||
            chargeType.includes("rs") ||
            rule.chargeType === 2 ||
            rule.chargeType === "2"
        ) {
            return `₹${penaltyNum.toLocaleString("en-IN")}`;
        }

        // 4. Default / Heuristic:
        if (penaltyNum === 0) {
            return "Free (₹0)";
        }
        // If penalty <= 100 without explicit currency, it is a percentage penalty
        if (penaltyNum > 0 && penaltyNum <= 100 && !rule.currency && !rule.currencyCode) {
            return `${penaltyNum}%`;
        }

        return `₹${penaltyNum.toLocaleString("en-IN")}`;
    };

    const formatRuleDate = (dateStr) => {
        if (!dateStr || dateStr.startsWith("0001") || dateStr.startsWith("1900")) return null;
        const m = parseRuleDateMoment(dateStr);
        return m ? m.format("DD-MM-YYYY") : dateStr.split(" ")[0];
    };

    const handelCancellationPolicy = (roomInfo) => {
        setRoomsData(roomInfo);
        let rawPolicy = roomInfo?.cancellationPolicy ?? null;
        let policyList = [];

        if (Array.isArray(rawPolicy)) {
            policyList = rawPolicy;
        } else if (rawPolicy && typeof rawPolicy === "object") {
            if (Array.isArray(rawPolicy.policies)) {
                policyList = rawPolicy.policies.map(p => typeof p === "string" ? { policies: p } : p);
            } else if (Array.isArray(rawPolicy.cancellationPolicy)) {
                policyList = rawPolicy.cancellationPolicy;
            } else {
                policyList = [rawPolicy];
            }
        } else if (typeof rawPolicy === "string" && rawPolicy.trim()) {
            policyList = [{ policies: rawPolicy }];
        }

        setCancellationInfo(policyList);
        setShowCancellationModal(true);
    };

    const handleinclusiondata = (val) => {
        setinclusiondata(val);
        setisinclusionvisible(true);
    };

    const viewMap = () => {
        const { latitude, longitude } = hotelDetailsRespObj;
        if (latitude && longitude) {
            const googleMapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
            window.open(googleMapsUrl, "_blank");
        } else {
            setActiveTab("location");
        }
    };

    const handleBackToResults = () => {
        if (window.history.length > 1) {
            history(-1);
        } else {
            const p = queryString.parse(window.location.search);
            const query = queryString.stringify({
                cityId: p.hotelCityCode || "",
                checkIn: p.checkInDate || "",
                checkOut: p.checkOutDate || "",
                roomGuests: p.roomGuests || "",
                nationality: p.nationality || "IN",
            });
            history(`/hotels/results?${query}`);
        }
    };

    const scrollToRooms = () => {
        setActiveTab("rooms");
        if (roomsSectionRef.current) {
            roomsSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    };

    // Date & Guest calculations
    const hotelDetUrlParams = queryString.parse(window.location.search);
    const checkInVal = hotelDetUrlParams?.checkInDate || hotelDetUrlParams?.checkIn;
    const checkOutVal = hotelDetUrlParams?.checkOutDate || hotelDetUrlParams?.checkOut;
    const checkInMoment = checkInVal ? moment(checkInVal) : (hotelDetailsRespObj?.request?.checkInDate ? moment(hotelDetailsRespObj.request.checkInDate) : null);
    const checkOutMoment = checkOutVal ? moment(checkOutVal) : (hotelDetailsRespObj?.request?.checkOutDate ? moment(hotelDetailsRespObj.request.checkOutDate) : null);
    const nightsCount = (checkInMoment && checkOutMoment) ? Math.max(1, checkOutMoment.diff(checkInMoment, "days")) : 1;

    const checkInDateFormatted = checkInMoment ? checkInMoment.format("DD MMM, YYYY") : "Select Date";
    const checkOutDateFormatted = checkOutMoment ? checkOutMoment.format("DD MMM, YYYY") : "Select Date";

    let urlRoomGuests = [];
    try {
        urlRoomGuests = hotelDetUrlParams?.roomGuests ? JSON.parse(hotelDetUrlParams.roomGuests) : [];
    } catch {
        urlRoomGuests = [];
    }

    const totalAdults = urlRoomGuests.reduce((acc, cur) => acc + (cur.noOfAdults || 0), 0) || 1;
    const totalChilds = urlRoomGuests.reduce((acc, cur) => acc + (cur.noOfChilds || cur.noOfChildren || 0), 0);
    const totalRooms = urlRoomGuests.length || 1;

    const firstRoom = filteredRooms?.[0];
    const firstRatePlan = firstRoom?.ratePlans?.[0];
    const hotelNameDisplay = hotelDetailsRespObj?.hotelName || hotelDetailsRespObj?.HotelName || hotelDetUrlParams?.hotelName || "";
    const starRatingDisplay = hotelDetailsRespObj?.starRating || hotelDetailsRespObj?.StarRating || hotelDetailsRespObj?.rating || hotelDetUrlParams?.starRating || "";
    const addressDisplay = hotelDetailsRespObj?.addresses?.address || hotelDetailsRespObj?.address || hotelDetailsRespObj?.hotelAddress || hotelDetUrlParams?.address || "";

    const startingPrice = useMemo(() => {
        const fromList = getDisplayListMinPrice(roomsDetails?.roomList);
        if (fromList > 0) return fromList;
        const firstP = Number(firstRatePlan?.price?.total || firstRatePlan?.avgPerRoomPerNightPrice || 0);
        return firstP;
    }, [roomsDetails.roomList, firstRatePlan]);

    const roomSliderSettings = {
        dots: true,
        infinite: true,
        speed: 400,
        slidesToShow: 1,
        slidesToScroll: 1,
        arrows: true,
    };

    return (
        <div className="hotel-details-page-v2">
            {/* Top Navigation & Breadcrumb */}
            <div className="hotel-top-nav-bar">
                <div className="container-custom">
                    <button className="back-btn-pill" onClick={handleBackToResults}>
                        <ArrowLeftOutlined />
                        <span>Back to Search Results</span>
                    </button>
                    <div className="hotel-search-badge-summary">
                        <span><CalendarOutlined /> {checkInDateFormatted} - {checkOutDateFormatted}</span>
                        <span className="divider">•</span>
                        <span><UserOutlined /> {totalRooms} Room{totalRooms > 1 ? "s" : ""}, {totalAdults + totalChilds} Guest{totalAdults + totalChilds > 1 ? "s" : ""}</span>
                    </div>
                </div>
            </div>

            <div className="container-custom hotel-main-content">
                {/* Hero Header Card */}
                <div className="hotel-hero-header-card">
                    {loading ? (
                        <Skeleton active paragraph={{ rows: 2 }} />
                    ) : (
                        <div className="hero-header-flex">
                            <div className="hero-title-area">
                                <div className="stars-and-badge">
                                    {Number(starRatingDisplay) > 0 && (
                                        <div className="luxury-star-badge">
                                            {[...Array(Math.min(5, Math.floor(Number(starRatingDisplay))))].map((_, i) => (
                                                <StarFilled key={i} className="star-gold" />
                                            ))}
                                            <span className="star-text">{starRatingDisplay} Star Hotel</span>
                                        </div>
                                    )}
                                    <span className="verified-badge">
                                        {/* <SafetyCertificateOutlined /> Verified Property */}
                                    </span>
                                </div>
                                <h1 className="main-hotel-name">{hotelNameDisplay || "Luxury Hotel & Suites"}</h1>
                                <p className="hotel-main-address">
                                    <EnvironmentOutlined className="pin-icon" />
                                    <span>{addressDisplay || "Prime Location City Center"}</span>
                                    <button type="button" className="view-map-link-btn" onClick={viewMap}>
                                        View on Map
                                    </button>
                                </p>
                            </div>

                            <div className="hero-price-cta-box">
                                {startingPrice > 0 && (
                                    <div className="price-tag-block">
                                        <span className="starts-from">Starting from</span>
                                        <div className="price-val">
                                            <span className="currency">₹</span>
                                            <span className="amount">{Math.round(startingPrice).toLocaleString("en-IN")}</span>
                                            <span className="per-night">/ night</span>
                                        </div>
                                        <span className="tax-subtext">+ taxes & fees applicable</span>
                                    </div>
                                )}
                                <Button type="primary" size="large" className="select-rooms-cta-btn" onClick={scrollToRooms}>
                                    Select Room
                                </Button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Hero 2-Column: Left Gallery & Right Quick Booking Card */}
                <div className="hotel-visual-section-grid">
                    {/* Left Gallery */}
                    <div className="hotel-gallery-wrapper">
                        {hotelDetailsRespObj?.images?.length > 0 ? (
                            <ImagesLightbox hotelImages={hotelDetailsRespObj.images} />
                        ) : loading ? (
                            <div className="gallery-skeleton-box">
                                <Skeleton.Image active style={{ width: "100%", height: "420px", borderRadius: "12px" }} />
                            </div>
                        ) : (
                            <ImagesLightbox hotelImages={[ImBUrl + "images/hotels/no_photo.png"]} />
                        )}
                    </div>

                    {/* Right Trip Summary Card & Quick Filters */}
                    <div className="hotel-summary-sidebar-card">
                        <div className="sidebar-card-header">
                            <h3>Reservation Overview</h3>
                            <span className="nights-badge">{nightsCount} Night{nightsCount > 1 ? "s" : ""}</span>
                        </div>

                        <div className="stay-dates-pill-grid">
                            <div className="date-block checkin">
                                <span className="lbl">CHECK-IN</span>
                                <strong>{checkInDateFormatted}</strong>
                                <span className="time-lbl">From 2:00 PM</span>
                            </div>
                            <div className="date-block checkout">
                                <span className="lbl">CHECK-OUT</span>
                                <strong>{checkOutDateFormatted}</strong>
                                <span className="time-lbl">Until 11:00 AM</span>
                            </div>
                        </div>

                        <div className="occupancy-pill">
                            <div className="occ-icon"><UserOutlined /></div>
                            <div className="occ-info">
                                <span className="occ-title">Rooms & Guests</span>
                                <span className="occ-desc">{totalRooms} Room{totalRooms > 1 ? "s" : ""} • {totalAdults} Adult{totalAdults > 1 ? "s" : ""}{totalChilds > 0 ? ` • ${totalChilds} Child` : ""}</span>
                            </div>
                        </div>

                        {/* Quick Live Filters */}
                        <div className="quick-filter-section">
                            <span className="qf-title">Quick Room Filters</span>
                            <div className="filter-chips-wrap">
                                {["Breakfast", "Half Board", "Full Board", "Refundable"].map((opt) => {
                                    const isSelected = selectedMealPlan.includes(opt);
                                    return (
                                        <button
                                            key={opt}
                                            type="button"
                                            className={`filter-chip ${isSelected ? "active" : ""}`}
                                            onClick={() => {
                                                if (isSelected) {
                                                    handleMealPlanSelection(selectedMealPlan.filter((x) => x !== opt));
                                                } else {
                                                    handleMealPlanSelection([...selectedMealPlan, opt]);
                                                }
                                            }}
                                        >
                                            {isSelected && <CheckOutlined className="chk-icon" />}
                                            {opt}
                                        </button>
                                    );
                                })}
                                {selectedMealPlan.length > 0 && (
                                    <button
                                        type="button"
                                        className="filter-chip reset"
                                        onClick={() => handleMealPlanSelection([])}
                                    >
                                        Clear All
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Location Preview Button */}
                        <div className="map-preview-card" onClick={viewMap}>
                            <img src={ImBUrl + "images/map-image.svg"} alt="Map Preview" />
                            <div className="map-overlay">
                                <CompassOutlined />
                                <span>Explore Area on Map</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Sticky Section Navigation Tabs */}
                <div className="hotel-sticky-nav-tabs">
                    <button
                        className={`tab-item-btn ${activeTab === "rooms" ? "active" : ""}`}
                        onClick={() => setActiveTab("rooms")}
                    >
                        <AppstoreOutlined />
                        <span>Available Rooms ({filteredRooms?.length || 0})</span>
                    </button>
                    <button
                        className={`tab-item-btn ${activeTab === "about" ? "active" : ""}`}
                        onClick={() => setActiveTab("about")}
                    >
                        <InfoCircleOutlined />
                        <span>About Hotel</span>
                    </button>
                    <button
                        className={`tab-item-btn ${activeTab === "facility" ? "active" : ""}`}
                        onClick={() => setActiveTab("facility")}
                    >
                        <CoffeeOutlined />
                        <span>Amenities & Facilities</span>
                    </button>
                    <button
                        className={`tab-item-btn ${activeTab === "location" ? "active" : ""}`}
                        onClick={() => setActiveTab("location")}
                    >
                        <CompassOutlined />
                        <span>Location & Map</span>
                    </button>
                    <button
                        className={`tab-item-btn ${activeTab === "policies" ? "active" : ""}`}
                        onClick={() => setActiveTab("policies")}
                    >
                        <FileTextOutlined />
                        <span>Hotel Policies</span>
                    </button>
                </div>

                {/* Tab Content Panels */}
                <div className="hotel-tab-content-container" ref={roomsSectionRef}>
                    {/* 1. ROOMS TAB */}
                    {activeTab === "rooms" && (
                        <div className="rooms-tab-pane">
                            <div className="rooms-header-row">
                                <div>
                                    <h2 className="section-title">Available Room Options</h2>
                                    <p className="section-subtitle">Select the room type and meal plan that best matches your trip</p>
                                </div>
                                {selectedMealPlan.length > 0 && (
                                    <div className="active-filter-alert">
                                        Showing rooms with: <strong>{selectedMealPlan.join(", ")}</strong>
                                        <button onClick={() => handleMealPlanSelection([])}>Reset</button>
                                    </div>
                                )}
                            </div>

                            {loading ? (
                                <div className="rooms-loading-state">
                                    {[...Array(3)].map((_, i) => (
                                        <div key={i} className="room-card-modern-skeleton">
                                            <Skeleton active avatar paragraph={{ rows: 3 }} />
                                        </div>
                                    ))}
                                </div>
                            ) : filteredRooms?.length > 0 ? (
                                <div className="rooms-card-list">
                                    {filteredRooms.map((hotelRoom, index) => (
                                        <div className="room-card-modern" key={hotelRoom?.offerKey || hotelRoom?.roomId || index}>
                                            <div className="room-card-header">
                                                <div className="room-title-area">
                                                    <h3 className="room-name">{hotelRoom?.roomName || hotelRoom?.roomDesc}</h3>
                                                    {Number(hotelRoom?.noOfRooms) > 1 && (
                                                        <Tag color="blue" style={{ marginTop: 6 }}>
                                                            {hotelRoom.noOfRooms} Rooms Combo
                                                        </Tag>
                                                    )}
                                                    {hotelRoom?.roomDesc && hotelRoom.roomDesc !== hotelRoom.roomName && (
                                                        <p className="room-short-desc">{hotelRoom.roomDesc}</p>
                                                    )}
                                                </div>
                                                <div className="room-occupancy-badges">
                                                    <span className="occ-badge">
                                                        <UserOutlined /> Max Adults: {Math.max(Number(hotelRoom?.maxAdult || hotelRoom?.adultCount || hotelRoom?.maxOccupancy || 0), totalAdults)}
                                                    </span>
                                                    <span className="occ-badge">
                                                        Children: {Math.max(Number(hotelRoom?.minChildren || hotelRoom?.childCount || 0), totalChilds)}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Room Images slider if available */}
                                            {hotelRoom?.roomImageList?.length > 0 && (
                                                <div className="room-slider-wrapper">
                                                    <Slider {...roomSliderSettings}>
                                                        {hotelRoom.roomImageList.slice(0, 4).map((img, imgIdx) => (
                                                            <div key={imgIdx} className="room-slide-item">
                                                                <img
                                                                    src={img}
                                                                    alt={hotelRoom.roomName}
                                                                    onError={(e) => { e.target.src = ImBUrl + "images/htImgs/no-htl.jpg"; }}
                                                                />
                                                            </div>
                                                        ))}
                                                    </Slider>
                                                </div>
                                            )}

                                            {/* Rate Plans List */}
                                            <div className="rate-plans-table">
                                                <div className="rate-table-head">
                                                    <div className="col-plan">BENEFITS & MEAL PLAN</div>
                                                    <div className="col-policy">CANCELLATION POLICY</div>
                                                    <div className="col-price">PRICE PER NIGHT</div>
                                                    <div className="col-action"></div>
                                                </div>

                                                {hotelRoom?.ratePlans?.map((ratePlan, rpIdx) => (
                                                    <div key={rpIdx} className="rate-plan-row">
                                                        {/* Inclusions / Meal Plan */}
                                                        <div className="col-plan">
                                                            {ratePlan?.ratePlanName && (
                                                                <div className="rate-plan-tag-name">{ratePlan.ratePlanName}</div>
                                                            )}
                                                            {ratePlan?.mealPlan && (
                                                                <div className="meal-plan-pill">
                                                                    <CoffeeOutlined /> {ratePlan.mealPlan.replace(/_/g, " ")}
                                                                </div>
                                                            )}
                                                            {ratePlan?.inclusions?.length > 0 && (() => {
                                                                const uniqueInclusions = [...new Set(ratePlan.inclusions.map((s) => String(s || "").trim()).filter(Boolean))];
                                                                return (
                                                                    <div className="inclusions-chips-list">
                                                                        {uniqueInclusions.slice(0, 3).map((inc, iIdx) => (
                                                                            <span key={iIdx} className="inc-chip">
                                                                                <CheckCircleFilled className="chk-green" /> {inc}
                                                                            </span>
                                                                        ))}
                                                                        {uniqueInclusions.length > 3 && (
                                                                            <button
                                                                                type="button"
                                                                                className="more-inc-btn"
                                                                                onClick={() => handleinclusiondata(uniqueInclusions)}
                                                                            >
                                                                                +{uniqueInclusions.length - 3} more
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })()}
                                                        </div>

                                                        {/* Cancellation Policy */}
                                                        <div className="col-policy">
                                                            {ratePlan?.refundable ? (
                                                                <div className="policy-refundable-wrap">
                                                                    <span className="refundable-pill">
                                                                        <CheckOutlined /> Free Cancellation
                                                                    </span>
                                                                    {getCancellationDateDisplay(ratePlan) && (
                                                                        <span className="cancellation-date-text">
                                                                            {getCancellationDateDisplay(ratePlan)}
                                                                        </span>
                                                                    )}
                                                                    <button
                                                                        type="button"
                                                                        className="view-policy-btn"
                                                                        onClick={() => handelCancellationPolicy({ ...ratePlan, roomName: hotelRoom.roomName })}
                                                                    >
                                                                        View Policy Rules
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <div className="policy-nonref-wrap">
                                                                    <span className="non-refundable-pill">Non-Refundable</span>
                                                                    <span className="non-ref-note">This booking cannot be cancelled or modified for a refund.</span>
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* Price */}
                                                        <div className="col-price">
                                                            <div className="price-display-box">
                                                                <span className="currency-symbol">₹</span>
                                                                <span className="amount-num">
                                                                    {Number(ratePlan?.price?.total || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                </span>
                                                            </div>
                                                            <span className="per-night-label">per night</span>
                                                        </div>

                                                        {/* CTA */}
                                                        <div className="col-action">
                                                            <Button
                                                                type="primary"
                                                                className="choose-room-primary-btn"
                                                                onClick={() => handleBookOffer(hotelRoom)}
                                                            >
                                                                {isCombinatorialSelection()
                                                                    ? isCardCombinatorialSelected(hotelRoom)
                                                                        ? "Selected"
                                                                        : "Select Room"
                                                                    : "Book Room"}
                                                            </Button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                    {isCombinatorialSelection() && (
                                        <div
                                            className="combinatorial-checkout-bar"
                                            style={{
                                                marginTop: 16,
                                                padding: "12px 16px",
                                                display: "flex",
                                                flexWrap: "wrap",
                                                gap: 12,
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                border: "1px solid #e8e8e8",
                                                borderRadius: 8,
                                                background: "#fafafa",
                                            }}
                                        >
                                            <span>
                                                {combinatorialSelection.length} of{" "}
                                                {roomsDetails?.requestedRoomCount || 1} room rate(s) selected
                                                {combinatorialSelection.length > 0 &&
                                                    combinatorialSelection.length <
                                                    (roomsDetails?.requestedRoomCount || 1) &&
                                                    " — choose one rate per room in your search."}
                                            </span>
                                            <Button
                                                type="primary"
                                                disabled={
                                                    combinatorialSelection.length !==
                                                    (roomsDetails?.requestedRoomCount || 1)
                                                }
                                                onClick={handleCombinatorialCheckout}
                                            >
                                                Continue to Checkout
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="no-rooms-fallback-card">
                                    <div className="fallback-content">
                                        <img src={ImBUrl + "images/filterno.jpg"} alt="No rooms" />
                                        <h3>No Rooms Match Your Selected Filters</h3>
                                        <p>Try clearing your meal plan or refundability filters to view all available room categories.</p>
                                        <Button type="primary" onClick={() => handleMealPlanSelection([])}>
                                            Clear All Filters
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* 2. ABOUT TAB */}
                    {activeTab === "about" && (
                        <div className="generic-tab-pane">
                            <h2 className="section-title">About {hotelNameDisplay || "the Property"}</h2>
                            <div className="editorial-description-content">
                                {hotelDetailsRespObj?.description ? (
                                    parse(hotelDetailsRespObj.description)
                                ) : hotelDetailsRespObj?.reservationPolicy ? (
                                    <p>{hotelDetailsRespObj.reservationPolicy}</p>
                                ) : (
                                    <p className="no-info-text">No detailed description currently provided for this property.</p>
                                )}
                            </div>
                        </div>
                    )}

                    {/* 3. FACILITY TAB */}
                    {activeTab === "facility" && (
                        <div className="generic-tab-pane">
                            <h2 className="section-title">Hotel Facilities & Amenities</h2>
                            <p className="section-subtitle">Services and features provided on premise for guests</p>
                            {hotelDetailsRespObj?.hotelFacility?.length > 0 ? (
                                <div className="facilities-pill-grid">
                                    {hotelDetailsRespObj.hotelFacility.map((facility, index) => (
                                        <div key={index} className="facility-grid-item">
                                            <CheckCircleFilled className="fac-icon" />
                                            <span>{facility}</span>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="no-info-text">No facilities listed for this property.</p>
                            )}
                        </div>
                    )}

                    {/* 4. LOCATION TAB */}
                    {activeTab === "location" && (
                        <div className="generic-tab-pane">
                            <h2 className="section-title">Location & Surroundings</h2>
                            <p className="location-address-text">
                                <EnvironmentOutlined /> {defaultProps?.center?.address || addressDisplay || "City Center"}
                            </p>
                            <div className="map-embed-wrapper">
                                <MapComponent center={{ lat: defaultProps.center.lat, lng: defaultProps.center.lng }} zoom={defaultProps.zoom} />
                            </div>
                        </div>
                    )}

                    {/* 5. POLICIES TAB */}
                    {activeTab === "policies" && (
                        <div className="generic-tab-pane">
                            <h2 className="section-title">Hotel Policies & Instructions</h2>
                            <div className="policies-cards-grid">
                                <div className="policy-info-card">
                                    <h3>Check-In & Check-Out Guidelines</h3>
                                    <ul className="policy-check-list">
                                        <li><CheckOutlined /> Government-issued photo identification and credit card / cash deposit required at check-in.</li>
                                        <li><CheckOutlined /> Primary guest must be at least 18 years of age.</li>
                                        <li><CheckOutlined /> Early check-in / late check-out is subject to room availability upon arrival.</li>
                                        <li><CheckOutlined /> In India, valid photo ID with address proof (Aadhar/Passport/Voter ID) is mandatory for all guests.</li>
                                    </ul>
                                </div>

                                <div className="policy-info-card">
                                    <h3>Special & Important Instructions</h3>
                                    <ul className="policy-check-list">
                                        <li><CheckOutlined /> Please notify the property at least 24 hours prior to arrival for late check-in arrangements.</li>
                                        <li><CheckOutlined /> Special requests cannot be guaranteed and are subject to availability upon check-in.</li>
                                        <li><CheckOutlined /> Optional services (telephone, minibar, room service, laundry) will incur additional on-site fees.</li>
                                    </ul>
                                </div>

                                <div className="policy-info-card full-width">
                                    <h3>Disclaimer & Booking Notification</h3>
                                    <p className="policy-disclaimer-text">
                                        Amenities and property features are provided directly by suppliers and are subject to availability.
                                        We recommend confirming specific property requirements directly with the hotel prior to arrival.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Cancellation Policy Modal */}
            <Modal
                wrapClassName="modalHeader amenitiesModal"
                title="Cancellation Policy Details"
                open={showcancellationModal}
                onCancel={() => setShowCancellationModal(false)}
                footer={null}
                width={560}
                centered
            >
                <div className="cancellation-modal-content">
                    {roomsData != null && (
                        <>
                            <div className="cancellation-room-header">
                                <h4>{roomsData.roomName?.split(",")[0]}</h4>
                                {roomsData.refundable ? (
                                    <Tag color="success">Refundable Room</Tag>
                                ) : (
                                    <Tag color="error">Non-Refundable Room</Tag>
                                )}
                            </div>

                            {cancellationInfo?.length > 0 ? (
                                <div className="cancellation-rules-list">
                                    {cancellationInfo.map((can, i) => {
                                        const penaltyNum = Number(can?.penaltyAmount ?? can?.amount ?? can?.penalty ?? 0);
                                        const isPenalty = penaltyNum > 0 || (can?.chargeType && !String(can.chargeType).toLowerCase().includes("free"));
                                        const formattedPenalty = formatCancellationPenalty(can);
                                        const fromDateDisp = formatRuleDate(can?.fromDate);
                                        const toDateDisp = formatRuleDate(can?.toDate);

                                        return (
                                            <div key={i} className={`cancellation-rule-card ${isPenalty ? "penalty" : "free"}`}>
                                                {can?.policies && typeof can.policies === "string" ? (
                                                    <div className="rule-text-full" style={{ padding: "4px 0", color: "#334155", fontSize: "13.5px" }}>
                                                        {can.policies}
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="rule-date-box">
                                                            <CalendarOutlined className="cal-icon" />
                                                            <div className="rule-dates">
                                                                {fromDateDisp && (
                                                                    <div><strong>From:</strong> {fromDateDisp}</div>
                                                                )}
                                                                {toDateDisp && (
                                                                    <div><strong>To:</strong> {toDateDisp}</div>
                                                                )}
                                                                {!fromDateDisp && !toDateDisp && (
                                                                    <div>Standard Policy Timeline</div>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="rule-penalty-box">
                                                            <span className="penalty-label">Cancellation Charge:</span>
                                                            <strong className="penalty-val">
                                                                {formattedPenalty}
                                                            </strong>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p className="no-cancellation-text">No detailed penalty breakdown provided by the supplier.</p>
                            )}
                        </>
                    )}
                </div>
            </Modal>

            {/* Inclusions Modal */}
            <Modal
                wrapClassName="modalHeader amenitiesModal"
                title="Room Inclusions & Amenities"
                open={isinclusionvisible}
                onCancel={() => setisinclusionvisible(false)}
                footer={null}
                width={500}
                centered
            >
                <div className="inclusions-modal-body">
                    {inclusiondata?.length > 0 ? (
                        <div className="inclusions-grid-list">
                            {inclusiondata.map((inc, idx) => (
                                <div key={idx} className="inclusion-popup-item">
                                    <CheckCircleFilled style={{ color: "#10b981", marginRight: 8 }} />
                                    <span>{inc}</span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p>No extra inclusions listed.</p>
                    )}
                </div>
            </Modal>
        </div>
    );
};

export default HotelDet;
