const { GoogleGenAI } = require("@google/genai");
const db = require("../config/database");
const { syncDuePeriodicMaintenanceOrders } = require("./periodicMaintenanceService");
const {
    TRAVELRIDE_SYSTEM_INSTRUCTION,
    DEFAULT_DELIVERY_FEE,
    BOOKING_DEPOSIT_RATE,
    DEFAULT_COLLATERAL_AMOUNT,
    DEFAULT_LATE_FEE_PER_HOUR
} = require("./travelrideKnowledge");

const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
const FALLBACK_GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const DEPRECATED_MODEL_PATTERN = /^gemini-(1\.0|1\.5|2\.0|2\.5)-/i;
const MAX_TOOL_ROUNDS = 3;
const MAX_HISTORY_MESSAGES = 8;

const TOOL_DECLARATIONS = [
    {
        type: "function",
        name: "searchAvailableVehicles",
        description:
            "Tìm kiếm tối đa 5 xe tự lái hiện đang ở trạng thái SAN_SANG và chưa có đơn thuê/bảo trì bận trong kho dữ liệu TravelRide. Luôn gọi hàm này khi khách hỏi tìm xe, gợi ý xe hoặc hỏi giá các dòng xe.",
        parameters: {
            type: "object",
            properties: {
                seats: {
                    type: "integer",
                    description: "Số chỗ ngồi mong muốn (ví dụ: 4, 5, 7)."
                },
                maxPrice: {
                    type: "number",
                    description: "Giá thuê tối đa mỗi ngày tính theo VNĐ (ví dụ: 1000000 cho 1 triệu/ngày)."
                },
                minPrice: {
                    type: "number",
                    description: "Giá thuê tối thiểu mỗi ngày tính theo VNĐ (ví dụ: 700000)."
                },
                fuelType: {
                    type: "string",
                    description: "Loại nhiên liệu: XANG, DAU, DIEN hoặc HYBRID."
                },
                transmission: {
                    type: "string",
                    description: "Loại hộp số: TU_DONG (số tự động) hoặc SO_SAN (số sàn)."
                },
                keyword: {
                    type: "string",
                    description: "Từ khóa tìm kiếm theo tên hãng, dòng xe, loại xe, biển số hoặc chi nhánh (ví dụ: Toyota, Fortuner, Mazda, SUV, Quận 1)."
                }
            }
        }
    },
    {
        type: "function",
        name: "getVehicleDetail",
        description:
            "Lấy thông số chi tiết của một xe cụ thể theo mã xe (vehicleId), gồm giá thuê ngày, phí trễ mỗi giờ, tiền cọc mặc định, số chỗ, nhiên liệu, hộp số và trạng thái sẵn sàng.",
        parameters: {
            type: "object",
            properties: {
                vehicleId: {
                    type: "integer",
                    description: "Mã xe (ID) trong hệ thống TravelRide."
                }
            },
            required: ["vehicleId"]
        }
    },
    {
        type: "function",
        name: "estimateRentalCost",
        description:
            "Tính dự toán chi phí thuê xe chính xác từ giá xe trong cơ sở dữ liệu theo số ngày thuê, bao gồm tổng tiền thuê, cọc giữ chỗ 30%, 70% còn lại lúc giao xe, ước tính phí giao xe tận nơi và 2 phương án thế chấp.",
        parameters: {
            type: "object",
            properties: {
                vehicleId: {
                    type: "integer",
                    description: "Mã xe (ID) cần tính dự toán chi phí."
                },
                days: {
                    type: "integer",
                    description: "Số ngày thuê dự kiến (số nguyên >= 1)."
                },
                deliveryRequired: {
                    type: "boolean",
                    description: "true nếu khách muốn giao xe tận nơi, false nếu tự đến chi nhánh nhận xe."
                }
            },
            required: ["vehicleId", "days"]
        }
    }
];

const removeVietnameseTones = (str = "") =>
    String(str)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toUpperCase()
        .trim();

const normalizeFuelType = (fuelType) => {
    if (!fuelType) return null;
    const normalized = removeVietnameseTones(fuelType);
    if (["XANG", "GASOLINE", "PETROL"].includes(normalized) || normalized.includes("XANG")) return "XANG";
    if (["DAU", "DIESEL"].includes(normalized) || normalized.includes("DAU")) return "DAU";
    if (["DIEN", "ELECTRIC", "EV"].includes(normalized) || normalized.includes("DIEN")) return "DIEN";
    if (normalized.includes("HYBRID")) return "HYBRID";
    return normalized;
};

const normalizeTransmission = (transmission) => {
    if (!transmission) return null;
    const normalized = removeVietnameseTones(transmission).replace(/[\s-]+/g, "_");
    if (["TU_DONG", "AT", "AUTOMATIC", "SO_TU_DONG"].includes(normalized) || normalized.includes("TU_DONG")) {
        return "TU_DONG";
    }
    if (["SO_SAN", "MT", "MANUAL", "SAN"].includes(normalized) || normalized.includes("SAN")) {
        return "SO_SAN";
    }
    return normalized;
};

const formatSuggestedVehicle = (row) => ({
    id: Number(row.ma_xe),
    ten_xe: `${row.ten_hang_xe || ""} ${row.ten_dong_xe || ""}`.trim(),
    bien_so_xe: row.bien_so_xe,
    so_cho: Number(row.so_cho || 0),
    loai_nhien_lieu: row.loai_nhien_lieu,
    hop_so: row.loai_hop_so,
    gia_thue_ngay: Number(row.gia_thue_ngay || 0),
    tien_coc_mac_dinh: Number(row.tien_coc_mac_dinh || DEFAULT_COLLATERAL_AMOUNT),
    hinh_anh: row.anh_dai_dien || null,
    ten_chi_nhanh: row.ten_chi_nhanh
});

const sanitizeVehicleForModel = (vehicle) => {
    const copy = { ...vehicle };
    if (typeof copy.hinh_anh === "string" && copy.hinh_anh.startsWith("data:")) {
        delete copy.hinh_anh;
    }
    return copy;
};

const AVAILABILITY_NOT_BUSY_SQL = `
    AND UPPER(COALESCE(xe.trang_thai, '')) = 'SAN_SANG'
    AND NOT EXISTS (
        SELECT 1
        FROM lenh_bao_tri lbt
        WHERE lbt.ma_xe = xe.ma_xe
          AND UPPER(COALESCE(lbt.trang_thai, '')) IN ('MOI_TAO', 'DANG_XU_LY', 'DANG_BAO_TRI')
    )
    AND NOT EXISTS (
        SELECT 1
        FROM chi_tiet_don_thue ctdt
        JOIN don_thue dt ON dt.ma_don_thue = ctdt.ma_don_thue
        WHERE ctdt.ma_xe = xe.ma_xe
          AND UPPER(COALESCE(dt.trang_thai, '')) NOT IN ('HUY', 'DA_HUY', 'TU_CHOI', 'TU_CHOI_DON', 'HOAN_THANH')
          AND (
              ctdt.thoi_gian_tra >= NOW()
              OR UPPER(COALESCE(dt.trang_thai, '')) IN ('CHO_XAC_NHAN', 'CHO_DUYET', 'CHO_DAT_COC', 'DA_XAC_NHAN', 'DANG_THUE')
              OR EXISTS (
                  SELECT 1
                  FROM thanh_toan tt
                  WHERE tt.ma_don_thue = dt.ma_don_thue
                    AND tt.loai_giao_dich = 'DAT_COC'
                    AND UPPER(COALESCE(tt.trang_thai, '')) IN ('DA_THANH_TOAN', 'CHO_THANH_TOAN')
              )
          )
    )
`;

const BASE_VEHICLE_SELECT_SQL = `
    SELECT
        xe.ma_xe,
        xe.bien_so_xe,
        xe.nam_san_xuat,
        xe.mau_xe,
        xe.gia_thue_ngay,
        xe.phi_tre_moi_gio,
        xe.tien_coc_mac_dinh,
        xe.trang_thai,
        hang.ten_hang_xe,
        dong.ten_dong_xe,
        dong.so_cho,
        dong.loai_hop_so,
        dong.loai_nhien_lieu,
        loai.ten_loai_xe,
        cn.ten_chi_nhanh,
        cn.dia_chi AS chi_nhanh_dia_chi,
        (
            SELECT hax.duong_dan_anh
            FROM hinh_anh_xe hax
            WHERE hax.ma_xe = xe.ma_xe
            ORDER BY hax.la_anh_dai_dien DESC, hax.ma_hinh_anh DESC
            LIMIT 1
        ) AS anh_dai_dien
    FROM xe
    JOIN dong_xe dong ON dong.ma_dong_xe = xe.ma_dong_xe
    JOIN hang_xe hang ON hang.ma_hang_xe = dong.ma_hang_xe
    JOIN loai_xe loai ON loai.ma_loai_xe = xe.ma_loai_xe
    JOIN chi_nhanh cn ON cn.ma_chi_nhanh = xe.ma_chi_nhanh
`;

const checkVehicleAvailableForRent = async (vehicleRow) => {
    const status = String(vehicleRow.trang_thai || "").toUpperCase();
    if (status !== "SAN_SANG") return false;

    const [activeMaintRows] = await db.query(
        `SELECT ma_lenh_bao_tri
         FROM lenh_bao_tri
         WHERE ma_xe = ?
           AND UPPER(COALESCE(trang_thai, '')) IN ('MOI_TAO', 'DANG_XU_LY', 'DANG_BAO_TRI')
         LIMIT 1`,
        [vehicleRow.ma_xe]
    );
    if (activeMaintRows.length > 0) return false;

    const [activeBookingRows] = await db.query(
        `SELECT dt.ma_don_thue
         FROM chi_tiet_don_thue ctdt
         JOIN don_thue dt ON dt.ma_don_thue = ctdt.ma_don_thue
         WHERE ctdt.ma_xe = ?
           AND UPPER(COALESCE(dt.trang_thai, '')) NOT IN ('HUY', 'DA_HUY', 'TU_CHOI', 'TU_CHOI_DON', 'HOAN_THANH')
           AND (
               ctdt.thoi_gian_tra >= NOW()
               OR UPPER(COALESCE(dt.trang_thai, '')) IN ('CHO_XAC_NHAN', 'CHO_DUYET', 'CHO_DAT_COC', 'DA_XAC_NHAN', 'DANG_THUE')
               OR EXISTS (
                   SELECT 1
                   FROM thanh_toan tt
                   WHERE tt.ma_don_thue = dt.ma_don_thue
                     AND tt.loai_giao_dich = 'DAT_COC'
                     AND UPPER(COALESCE(tt.trang_thai, '')) IN ('DA_THANH_TOAN', 'CHO_THANH_TOAN')
               )
           )
         LIMIT 1`,
        [vehicleRow.ma_xe]
    );

    return activeBookingRows.length === 0;
};

const searchAvailableVehicles = async (args = {}, suggestedVehiclesMap = new Map()) => {
    try {
        await syncDuePeriodicMaintenanceOrders();
    } catch (err) {
        console.warn("AI_SYNC_MAINTENANCE_WARN:", err.message);
    }

    let whereClause = "1=1 " + AVAILABILITY_NOT_BUSY_SQL;
    const params = [];

    const seats = Number(args.seats);
    if (Number.isInteger(seats) && seats > 0) {
        whereClause += " AND dong.so_cho = ?";
        params.push(seats);
    }

    const minPrice = Number(args.minPrice);
    if (Number.isFinite(minPrice) && minPrice > 0) {
        whereClause += " AND xe.gia_thue_ngay >= ?";
        params.push(minPrice);
    }

    const maxPrice = Number(args.maxPrice);
    if (Number.isFinite(maxPrice) && maxPrice > 0) {
        whereClause += " AND xe.gia_thue_ngay <= ?";
        params.push(maxPrice);
    }

    const normalizedFuel = normalizeFuelType(args.fuelType);
    if (normalizedFuel) {
        whereClause += " AND UPPER(COALESCE(dong.loai_nhien_lieu, '')) = ?";
        params.push(normalizedFuel);
    }

    const normalizedTransmission = normalizeTransmission(args.transmission);
    if (normalizedTransmission) {
        whereClause += " AND UPPER(COALESCE(dong.loai_hop_so, '')) = ?";
        params.push(normalizedTransmission);
    }

    const keyword = String(args.keyword || "").trim();
    if (keyword) {
        whereClause += ` AND (
            CONCAT(hang.ten_hang_xe, ' ', dong.ten_dong_xe) LIKE ?
            OR hang.ten_hang_xe LIKE ?
            OR dong.ten_dong_xe LIKE ?
            OR loai.ten_loai_xe LIKE ?
            OR xe.bien_so_xe LIKE ?
            OR cn.ten_chi_nhanh LIKE ?
        )`;
        const likeTerm = `%${keyword}%`;
        params.push(likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm);
    }

    const sql = `${BASE_VEHICLE_SELECT_SQL} WHERE ${whereClause} ORDER BY xe.gia_thue_ngay ASC, xe.ma_xe DESC LIMIT 5`;
    const [rows] = await db.query(sql, params);

    const vehicles = rows.map(formatSuggestedVehicle);
    for (const vehicle of vehicles) {
        if (!suggestedVehiclesMap.has(vehicle.id)) {
            suggestedVehiclesMap.set(vehicle.id, vehicle);
        }
    }

    return {
        total_found: vehicles.length,
        vehicles: vehicles.map(sanitizeVehicleForModel)
    };
};

const getVehicleDetail = async (args = {}, suggestedVehiclesMap = new Map()) => {
    const vehicleId = Number(args.vehicleId);
    if (!Number.isInteger(vehicleId) || vehicleId <= 0) {
        return { found: false, message: "Mã xe không hợp lệ." };
    }

    const [rows] = await db.query(`${BASE_VEHICLE_SELECT_SQL} WHERE xe.ma_xe = ? LIMIT 1`, [vehicleId]);
    if (rows.length === 0) {
        return { found: false, message: `Không tìm thấy xe có mã ${vehicleId}.` };
    }

    const row = rows[0];
    const isAvailableForRent = await checkVehicleAvailableForRent(row);
    const card = formatSuggestedVehicle(row);

    if (isAvailableForRent && !suggestedVehiclesMap.has(card.id)) {
        suggestedVehiclesMap.set(card.id, card);
    }

    return {
        found: true,
        vehicle: {
            ...sanitizeVehicleForModel(card),
            nam_san_xuat: row.nam_san_xuat || null,
            mau_xe: row.mau_xe || null,
            loai_xe: row.ten_loai_xe || null,
            phi_tre_moi_gio: Number(row.phi_tre_moi_gio || DEFAULT_LATE_FEE_PER_HOUR),
            dia_chi_chi_nhanh: row.chi_nhanh_dia_chi || null,
            trang_thai: row.trang_thai,
            is_available_for_rent: isAvailableForRent
        }
    };
};

const estimateRentalCost = async (args = {}, suggestedVehiclesMap = new Map()) => {
    const vehicleId = Number(args.vehicleId);
    const days = Math.max(1, Math.round(Number(args.days) || 0));
    const deliveryRequired = Boolean(args.deliveryRequired);

    if (!Number.isInteger(vehicleId) || vehicleId <= 0) {
        return { success: false, message: "Mã xe không hợp lệ để tính chi phí." };
    }

    const [rows] = await db.query(`${BASE_VEHICLE_SELECT_SQL} WHERE xe.ma_xe = ? LIMIT 1`, [vehicleId]);
    if (rows.length === 0) {
        return { success: false, message: `Không tìm thấy xe có mã ${vehicleId}.` };
    }

    const row = rows[0];
    const isAvailableForRent = await checkVehicleAvailableForRent(row);
    const card = formatSuggestedVehicle(row);

    if (isAvailableForRent && !suggestedVehiclesMap.has(card.id)) {
        suggestedVehiclesMap.set(card.id, card);
    }

    const dailyRate = Number(row.gia_thue_ngay || 0);
    const totalRentalFee = dailyRate * days;
    const bookingDeposit30 = Math.round((totalRentalFee * BOOKING_DEPOSIT_RATE) / 1000) * 1000;
    const remainingRental70 = Math.max(0, totalRentalFee - bookingDeposit30);
    const estimatedDeliveryFee = deliveryRequired ? DEFAULT_DELIVERY_FEE : 0;
    const payableAtHandover = remainingRental70 + estimatedDeliveryFee;
    const grandTotalRentalAndDelivery = totalRentalFee + estimatedDeliveryFee;
    const collateralCashAmount = Number(row.tien_coc_mac_dinh || DEFAULT_COLLATERAL_AMOUNT);

    return {
        success: true,
        vehicle: {
            id: card.id,
            ten_xe: card.ten_xe,
            bien_so_xe: card.bien_so_xe,
            so_cho: card.so_cho,
            ten_chi_nhanh: card.ten_chi_nhanh,
            is_available_for_rent: isAvailableForRent
        },
        estimate: {
            so_ngay_thue: days,
            gia_thue_ngay: dailyRate,
            tong_tien_thue: totalRentalFee,
            coc_giu_cho_30_online: bookingDeposit30,
            tien_thue_con_lai_70_khi_giao_xe: remainingRental70,
            giao_xe_tan_noi: deliveryRequired,
            phi_giao_xe_uoc_tinh: estimatedDeliveryFee,
            tong_thanh_toan_luc_ban_giao: payableAtHandover,
            tong_chi_phi_thue_va_giao_xe: grandTotalRentalAndDelivery,
            phi_tre_moi_gio: Number(row.phi_tre_moi_gio || DEFAULT_LATE_FEE_PER_HOUR),
            ghi_chu_phi_giao_xe: deliveryRequired
                ? "Phí giao xe tận nơi mặc định tham khảo 100.000đ, thu cùng 70% tiền thuê còn lại khi bàn giao xe."
                : "Khách tự đến Chi nhánh Quận 1, TP.HCM (123 Lê Lợi, Quận 1, TP.HCM) nhận xe, không phát sinh phí giao xe.",
            lua_chon_the_chap_bat_buoc: [
                {
                    hinh_thuc: "TIEN_MAT_HOAC_CHUYEN_KHOAN",
                    so_tien: collateralCashAmount,
                    mo_ta: `Tiền mặt / Chuyển khoản ${collateralCashAmount.toLocaleString("vi-VN")}đ (theo mức cọc mặc định của xe, khung 5.000.000đ - 15.000.000đ tùy dòng xe).`
                },
                {
                    hinh_thuc: "XE_MAY_VA_CA_VET_GOC",
                    so_tien: 0,
                    mo_ta: "Xe máy chính chủ kèm Cà vẹt (giấy đăng ký xe) bản gốc."
                }
            ]
        }
    };
};

const executeToolCall = async (name, args, suggestedVehiclesMap) => {
    switch (name) {
        case "searchAvailableVehicles":
            return await searchAvailableVehicles(args, suggestedVehiclesMap);
        case "getVehicleDetail":
            return await getVehicleDetail(args, suggestedVehiclesMap);
        case "estimateRentalCost":
            return await estimateRentalCost(args, suggestedVehiclesMap);
        default:
            return { error: `Không hỗ trợ công cụ: ${name}` };
    }
};

const resolveModelCandidates = () => {
    const envModel = String(process.env.GEMINI_MODEL || "").trim();
    let primaryModel = envModel || DEFAULT_GEMINI_MODEL;

    // Tự động nâng cấp nếu biến môi trường còn cấu hình model cũ đã ngừng hỗ trợ (ví dụ gemini-2.5-flash)
    if (DEPRECATED_MODEL_PATTERN.test(primaryModel)) {
        primaryModel = DEFAULT_GEMINI_MODEL;
    }

    const candidates = [primaryModel];
    for (const fallback of FALLBACK_GEMINI_MODELS) {
        if (!candidates.includes(fallback)) {
            candidates.push(fallback);
        }
    }
    return candidates;
};

const buildInitialSteps = (message, history = []) => {
    const steps = [];
    const safeHistory = Array.isArray(history) ? history.slice(-MAX_HISTORY_MESSAGES) : [];

    for (const item of safeHistory) {
        if (!item || typeof item !== "object") continue;
        const rawText = String(item.content ?? item.text ?? item.message ?? "").trim();
        if (!rawText) continue;

        const clippedText = rawText.slice(0, 1500);
        const role = String(item.role || "").toLowerCase();

        if (role === "user") {
            steps.push({
                type: "user_input",
                content: [{ type: "text", text: clippedText }]
            });
        } else if (role === "assistant" || role === "model") {
            // Không bắt đầu lịch sử hội thoại bằng lượt của model
            if (steps.length === 0) continue;
            steps.push({
                type: "model_output",
                content: [{ type: "text", text: clippedText }]
            });
        }
    }

    steps.push({
        type: "user_input",
        content: [{ type: "text", text: message }]
    });

    return steps;
};

const extractReplyText = (interaction) => {
    if (typeof interaction?.output_text === "string" && interaction.output_text.trim()) {
        return interaction.output_text.trim();
    }

    const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
    const textParts = [];
    for (const step of steps) {
        if (step?.type === "model_output" && Array.isArray(step.content)) {
            for (const part of step.content) {
                if (part?.type === "text" && typeof part.text === "string" && part.text.trim()) {
                    textParts.push(part.text.trim());
                }
            }
        }
    }
    return textParts.join("\n").trim();
};

const isRetryableModelFailure = (error) => {
    const status = Number(error?.status || error?.statusCode || 0);
    const msg = String(error?.message || "").toLowerCase();
    return (
        status === 404 ||
        status === 429 ||
        status === 500 ||
        status === 503 ||
        msg.includes("high demand") ||
        msg.includes("service_unavailable") ||
        msg.includes("no longer available") ||
        msg.includes("unusable")
    );
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const createInteractionWithFallback = async (ai, modelCandidates, requestPayload) => {
    let lastError = null;
    for (let i = 0; i < modelCandidates.length; i++) {
        const model = modelCandidates[i];
        const maxAttempts = i === modelCandidates.length - 1 ? 2 : 1;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                const response = await ai.interactions.create(
                    {
                        ...requestPayload,
                        model
                    },
                    {
                        retries: { strategy: "none" },
                        timeout_ms: 25000
                    }
                );
                return { response, activeModel: model };
            } catch (error) {
                lastError = error;
                if (attempt < maxAttempts && isRetryableModelFailure(error)) {
                    await sleep(1000);
                    continue;
                }
                const hasNextModel = i < modelCandidates.length - 1;
                if (hasNextModel && isRetryableModelFailure(error)) {
                    console.warn(
                        `AI_MODEL_FALLBACK: Model "${model}" gặp lỗi (${error.status || error.message}), chuyển sang "${modelCandidates[i + 1]}".`
                    );
                    break;
                }
                throw error;
            }
        }
    }
    throw lastError;
};

const chatWithTravelRideAI = async ({ message, history = [] }) => {
    const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
        const err = new Error("MISSING_GEMINI_API_KEY");
        err.code = "MISSING_GEMINI_API_KEY";
        throw err;
    }

    const ai = new GoogleGenAI({ apiKey });
    let modelCandidates = resolveModelCandidates();
    const conversationSteps = buildInitialSteps(message, history);
    const suggestedVehiclesMap = new Map();

    let finalReply = "";

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const { response, activeModel } = await createInteractionWithFallback(ai, modelCandidates, {
            store: false,
            system_instruction: TRAVELRIDE_SYSTEM_INSTRUCTION,
            input: conversationSteps,
            tools: TOOL_DECLARATIONS,
            generation_config: {
                temperature: 0.4
            }
        });

        // Ưu tiên giữ model đã phản hồi ổn định lên đầu danh sách nhưng vẫn giữ fallback nếu có lỗi tạm thời
        if (activeModel !== modelCandidates[0]) {
            modelCandidates = [activeModel, ...modelCandidates.filter((m) => m !== activeModel)];
        }

        const responseSteps = Array.isArray(response?.steps) ? response.steps : [];
        if (responseSteps.length > 0) {
            conversationSteps.push(...responseSteps);
        }

        const functionCalls = responseSteps.filter((step) => step && step.type === "function_call");
        if (functionCalls.length === 0) {
            finalReply = extractReplyText(response);
            break;
        }

        for (const call of functionCalls) {
            let toolResult;
            try {
                toolResult = await executeToolCall(call.name, call.arguments || {}, suggestedVehiclesMap);
            } catch (toolError) {
                console.error(`AI_TOOL_EXECUTION_ERROR (${call.name}):`, toolError);
                toolResult = {
                    error: "Không thể truy vấn dữ liệu hệ thống vào lúc này. Vui lòng thử lại sau."
                };
            }

            conversationSteps.push({
                type: "function_result",
                name: call.name,
                call_id: call.id,
                result: [{ type: "text", text: JSON.stringify(toolResult) }]
            });
        }
    }

    // Nếu sau 3 vòng gọi tool mà model vẫn chưa sinh câu trả lời cuối, gọi 1 lượt kết thúc không kèm tools
    if (!finalReply) {
        const { response } = await createInteractionWithFallback(ai, modelCandidates, {
            store: false,
            system_instruction: TRAVELRIDE_SYSTEM_INSTRUCTION,
            input: conversationSteps,
            generation_config: {
                temperature: 0.4
            }
        });
        finalReply = extractReplyText(response);
    }

    return {
        reply:
            finalReply ||
            "Xin lỗi, tôi chưa thể tổng hợp câu trả lời lúc này. Bạn vui lòng đặt lại câu hỏi cụ thể hơn nhé!",
        suggestedVehicles: Array.from(suggestedVehiclesMap.values())
    };
};

module.exports = {
    chatWithTravelRideAI,
    searchAvailableVehicles,
    getVehicleDetail,
    estimateRentalCost
};
