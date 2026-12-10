-- Structure only. Import into an empty MySQL 8 database.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `anh_kiem_tra_xe` (
  `ma_anh_kiem_tra` int NOT NULL AUTO_INCREMENT,
  `ma_ban_giao` int DEFAULT NULL,
  `ma_nhan_lai` int DEFAULT NULL,
  `duong_dan_anh` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `thoi_gian_chup` datetime DEFAULT CURRENT_TIMESTAMP,
  `loai_anh` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ghi_chu` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`ma_anh_kiem_tra`),
  KEY `ma_ban_giao` (`ma_ban_giao`),
  KEY `ma_nhan_lai` (`ma_nhan_lai`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ban_giao_xe` (
  `ma_ban_giao` int NOT NULL AUTO_INCREMENT,
  `ma_don_thue` int NOT NULL,
  `ma_xe` int NOT NULL,
  `ma_nhan_vien` int NOT NULL,
  `thoi_gian_ban_giao` datetime NOT NULL,
  `so_km_ban_giao` int UNSIGNED NOT NULL,
  `muc_nhien_lieu` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tinh_trang_xe` text COLLATE utf8mb4_unicode_ci,
  `xac_nhan_khach_hang` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ghi_chu` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`ma_ban_giao`),
  KEY `ma_don_thue` (`ma_don_thue`),
  KEY `ma_xe` (`ma_xe`),
  KEY `ma_nhan_vien` (`ma_nhan_vien`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `but_toan_ke_toan` (
  `ma_but_toan` int NOT NULL AUTO_INCREMENT,
  `ma_phieu_thu` int DEFAULT NULL,
  `ma_phieu_chi` int DEFAULT NULL,
  `ngay_hach_toan` date NOT NULL,
  `dien_giai` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'NHAP',
  `ngay_tao` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`ma_but_toan`),
  KEY `ma_phieu_thu` (`ma_phieu_thu`),
  KEY `ma_phieu_chi` (`ma_phieu_chi`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chi_nhanh` (
  `ma_chi_nhanh` int NOT NULL AUTO_INCREMENT,
  `ten_chi_nhanh` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `dia_chi` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_dien_thoai` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'HOAT_DONG',
  PRIMARY KEY (`ma_chi_nhanh`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chi_tiet_but_toan` (
  `ma_chi_tiet_but_toan` int NOT NULL AUTO_INCREMENT,
  `ma_but_toan` int NOT NULL,
  `ma_tai_khoan_ke_toan` int NOT NULL,
  `so_tien_no` decimal(15,2) DEFAULT '0.00',
  `so_tien_co` decimal(15,2) DEFAULT '0.00',
  `dien_giai` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`ma_chi_tiet_but_toan`),
  KEY `ma_but_toan` (`ma_but_toan`),
  KEY `ma_tai_khoan_ke_toan` (`ma_tai_khoan_ke_toan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chi_tiet_don_thue` (
  `ma_chi_tiet_don_thue` int NOT NULL AUTO_INCREMENT,
  `ma_don_thue` int NOT NULL,
  `ma_xe` int NOT NULL,
  `thoi_gian_nhan` datetime NOT NULL,
  `thoi_gian_tra` datetime NOT NULL,
  `don_gia_ngay` decimal(15,2) NOT NULL,
  `so_ngay_thue` decimal(8,2) NOT NULL,
  `thanh_tien` decimal(15,2) NOT NULL,
  PRIMARY KEY (`ma_chi_tiet_don_thue`),
  KEY `ma_don_thue` (`ma_don_thue`),
  KEY `idx_ctdt_xe_time` (`ma_xe`,`thoi_gian_nhan`,`thoi_gian_tra`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ct_phieu_nhap` (
  `ma_ct_phieu_nhap` int NOT NULL AUTO_INCREMENT,
  `ma_phieu_nhap` int NOT NULL,
  `ma_vat_tu` int NOT NULL,
  `so_luong` decimal(12,2) NOT NULL,
  `don_gia_nhap` decimal(15,2) NOT NULL,
  `thanh_tien` decimal(15,2) NOT NULL,
  PRIMARY KEY (`ma_ct_phieu_nhap`),
  KEY `ma_phieu_nhap` (`ma_phieu_nhap`),
  KEY `ma_vat_tu` (`ma_vat_tu`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ct_phieu_xuat` (
  `ma_ct_phieu_xuat` int NOT NULL AUTO_INCREMENT,
  `ma_phieu_xuat` int NOT NULL,
  `ma_vat_tu` int NOT NULL,
  `so_luong` decimal(12,2) NOT NULL,
  `don_gia_xuat` decimal(15,2) NOT NULL,
  `thanh_tien` decimal(15,2) NOT NULL,
  PRIMARY KEY (`ma_ct_phieu_xuat`),
  KEY `ma_phieu_xuat` (`ma_phieu_xuat`),
  KEY `ma_vat_tu` (`ma_vat_tu`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `danh_muc_thu_chi` (
  `ma_danh_muc` int NOT NULL AUTO_INCREMENT,
  `ten_danh_muc` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `loai_danh_muc` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mo_ta` text COLLATE utf8mb4_unicode_ci,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'HOAT_DONG',
  PRIMARY KEY (`ma_danh_muc`),
  UNIQUE KEY `uq_dm_thuchi` (`ten_danh_muc`,`loai_danh_muc`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dong_xe` (
  `ma_dong_xe` int NOT NULL AUTO_INCREMENT,
  `ma_hang_xe` int NOT NULL,
  `ten_dong_xe` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nam_san_xuat` smallint DEFAULT NULL,
  `so_cho` tinyint UNSIGNED DEFAULT NULL,
  `loai_hop_so` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `loai_nhien_lieu` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mo_ta` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`ma_dong_xe`),
  KEY `ma_hang_xe` (`ma_hang_xe`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `don_thue` (
  `ma_don_thue` int NOT NULL AUTO_INCREMENT,
  `ma_khach_hang` int NOT NULL,
  `ma_chi_nhanh_nhan` int NOT NULL,
  `ma_chi_nhanh_tra` int NOT NULL,
  `thoi_diem_dat` datetime DEFAULT CURRENT_TIMESTAMP,
  `tong_tien_thue` decimal(15,2) DEFAULT '0.00',
  `tien_coc` decimal(15,2) DEFAULT '0.00',
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'CHO_XAC_NHAN',
  `ghi_chu` text COLLATE utf8mb4_unicode_ci,
  `hinh_thuc_nhan_xe` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'TAI_BAI',
  `dia_chi_giao_xe` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phi_giao_xe` decimal(15,2) NOT NULL DEFAULT '0.00',
  `hinh_thuc_the_chap` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'TIEN_MAT',
  `tien_coc_the_chap` decimal(15,2) NOT NULL DEFAULT '0.00',
  `tien_coc_giu_cho` decimal(15,2) NOT NULL DEFAULT '0.00',
  `tien_thue_con_lai` decimal(15,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`ma_don_thue`),
  KEY `ma_khach_hang` (`ma_khach_hang`),
  KEY `ma_chi_nhanh_nhan` (`ma_chi_nhanh_nhan`),
  KEY `ma_chi_nhanh_tra` (`ma_chi_nhanh_tra`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hang_xe` (
  `ma_hang_xe` int NOT NULL AUTO_INCREMENT,
  `ten_hang_xe` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`ma_hang_xe`),
  UNIQUE KEY `ten_hang_xe` (`ten_hang_xe`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hinh_anh_xe` (
  `ma_hinh_anh` int NOT NULL AUTO_INCREMENT,
  `ma_xe` int NOT NULL,
  `duong_dan_anh` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `loai_anh` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `la_anh_dai_dien` tinyint(1) DEFAULT '0',
  PRIMARY KEY (`ma_hinh_anh`),
  KEY `ma_xe` (`ma_xe`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hoa_don` (
  `ma_hoa_don` int NOT NULL AUTO_INCREMENT,
  `ma_don_thue` int NOT NULL,
  `so_hoa_don` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ngay_lap` datetime DEFAULT CURRENT_TIMESTAMP,
  `tien_truoc_thue` decimal(15,2) DEFAULT '0.00',
  `tien_thue` decimal(15,2) DEFAULT '0.00',
  `tong_tien` decimal(15,2) DEFAULT '0.00',
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'NHAP',
  `duong_dan_file` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`ma_hoa_don`),
  UNIQUE KEY `so_hoa_don` (`so_hoa_don`),
  KEY `ma_don_thue` (`ma_don_thue`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hop_dong` (
  `ma_hop_dong` int NOT NULL AUTO_INCREMENT,
  `ma_don_thue` int NOT NULL,
  `so_hop_dong` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ngay_lap` datetime DEFAULT CURRENT_TIMESTAMP,
  `ngay_bat_dau` datetime NOT NULL,
  `ngay_ket_thuc` datetime NOT NULL,
  `tong_gia_tri` decimal(15,2) NOT NULL,
  `dieu_khoan` text COLLATE utf8mb4_unicode_ci,
  `duong_dan_file` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'NHAP',
  PRIMARY KEY (`ma_hop_dong`),
  UNIQUE KEY `ma_don_thue` (`ma_don_thue`),
  UNIQUE KEY `so_hop_dong` (`so_hop_dong`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ket_qua_kiem_dinh` (
  `ma_ket_qua` int NOT NULL AUTO_INCREMENT,
  `ma_phieu_kiem_dinh` int NOT NULL,
  `ten_hang_muc` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ket_qua` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mo_ta_loi` text COLLATE utf8mb4_unicode_ci,
  `duong_dan_hinh_anh` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`ma_ket_qua`),
  KEY `ma_phieu_kiem_dinh` (`ma_phieu_kiem_dinh`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `khach_hang` (
  `ma_khach_hang` int NOT NULL AUTO_INCREMENT,
  `ma_tai_khoan` int NOT NULL,
  `ho_ten` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_dien_thoai` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dia_chi` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `so_cccd` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_gplx` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `hang_gplx` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ngay_het_han_gplx` date DEFAULT NULL,
  `ngay_tao` datetime DEFAULT CURRENT_TIMESTAMP,
  `trang_thai_xac_minh_gplx` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CHO_XAC_MINH',
  `ghi_chu_xac_minh_gplx` text COLLATE utf8mb4_unicode_ci,
  `ma_nhan_vien_xac_minh_gplx` int DEFAULT NULL,
  `thoi_diem_xac_minh_gplx` datetime DEFAULT NULL,
  PRIMARY KEY (`ma_khach_hang`),
  UNIQUE KEY `ma_tai_khoan` (`ma_tai_khoan`),
  UNIQUE KEY `so_cccd` (`so_cccd`),
  UNIQUE KEY `so_gplx` (`so_gplx`),
  KEY `fk_khach_hang_nhan_vien_xac_minh_gplx` (`ma_nhan_vien_xac_minh_gplx`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kho` (
  `ma_kho` int NOT NULL AUTO_INCREMENT,
  `ma_chi_nhanh` int NOT NULL,
  `ma_nhan_vien_quan_ly` int DEFAULT NULL,
  `ten_kho` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `dia_chi` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'HOAT_DONG',
  PRIMARY KEY (`ma_kho`),
  KEY `ma_chi_nhanh` (`ma_chi_nhanh`),
  KEY `ma_nhan_vien_quan_ly` (`ma_nhan_vien_quan_ly`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lenh_bao_tri` (
  `ma_lenh_bao_tri` int NOT NULL AUTO_INCREMENT,
  `ma_xe` int NOT NULL,
  `ma_phieu_kiem_dinh` int DEFAULT NULL,
  `ma_nhan_vien_phu_trach` int DEFAULT NULL,
  `loai_bao_tri` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `noi_dung_cong_viec` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `thoi_gian_tiep_nhan` datetime DEFAULT CURRENT_TIMESTAMP,
  `thoi_gian_bat_dau` datetime DEFAULT NULL,
  `thoi_gian_hoan_tat` datetime DEFAULT NULL,
  `chi_phi_du_kien` decimal(15,2) DEFAULT '0.00',
  `chi_phi_thuc_te` decimal(15,2) DEFAULT '0.00',
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'MOI_TAO',
  PRIMARY KEY (`ma_lenh_bao_tri`),
  KEY `ma_xe` (`ma_xe`),
  KEY `ma_phieu_kiem_dinh` (`ma_phieu_kiem_dinh`),
  KEY `ma_nhan_vien_phu_trach` (`ma_nhan_vien_phu_trach`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lich_su_don_thue` (
  `ma_lich_su` int NOT NULL AUTO_INCREMENT,
  `ma_don_thue` int NOT NULL,
  `ma_nhan_vien` int DEFAULT NULL,
  `trang_thai_cu` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai_moi` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `thoi_diem_thay_doi` datetime DEFAULT CURRENT_TIMESTAMP,
  `ghi_chu` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`ma_lich_su`),
  KEY `ma_don_thue` (`ma_don_thue`),
  KEY `ma_nhan_vien` (`ma_nhan_vien`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `loai_xe` (
  `ma_loai_xe` int NOT NULL AUTO_INCREMENT,
  `ten_loai_xe` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mo_ta` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`ma_loai_xe`),
  UNIQUE KEY `ten_loai_xe` (`ten_loai_xe`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `nhan_lai_xe` (
  `ma_nhan_lai` int NOT NULL AUTO_INCREMENT,
  `ma_don_thue` int NOT NULL,
  `ma_xe` int NOT NULL,
  `ma_nhan_vien` int NOT NULL,
  `thoi_gian_nhan_lai` datetime NOT NULL,
  `so_km_nhan_lai` int UNSIGNED NOT NULL,
  `muc_nhien_lieu` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tinh_trang_xe` text COLLATE utf8mb4_unicode_ci,
  `ghi_chu` text COLLATE utf8mb4_unicode_ci,
  `so_gio_tre` int NOT NULL DEFAULT '0',
  `phi_tre_gio` decimal(15,2) NOT NULL DEFAULT '0.00',
  `phi_nhien_lieu` decimal(15,2) NOT NULL DEFAULT '0.00',
  `phi_etc` decimal(15,2) NOT NULL DEFAULT '0.00',
  `phi_ve_sinh` decimal(15,2) NOT NULL DEFAULT '0.00',
  `phi_hu_hong` decimal(15,2) NOT NULL DEFAULT '0.00',
  `tong_phi_phat_sinh` decimal(15,2) NOT NULL DEFAULT '0.00',
  `tien_hoan_coc_du` decimal(15,2) NOT NULL DEFAULT '0.00',
  `tien_thu_them` decimal(15,2) NOT NULL DEFAULT '0.00',
  `trang_thai_quyet_toan` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DA_QUYET_TOAN',
  PRIMARY KEY (`ma_nhan_lai`),
  KEY `ma_don_thue` (`ma_don_thue`),
  KEY `ma_xe` (`ma_xe`),
  KEY `ma_nhan_vien` (`ma_nhan_vien`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `nhan_vien` (
  `ma_nhan_vien` int NOT NULL AUTO_INCREMENT,
  `ma_tai_khoan` int NOT NULL,
  `ma_chi_nhanh` int NOT NULL,
  `ma_nhan_vien_noi_bo` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ho_ten` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_dien_thoai` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chuc_vu` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ngay_vao_lam` date DEFAULT NULL,
  `luong_co_ban` decimal(15,2) DEFAULT '0.00',
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'DANG_LAM',
  PRIMARY KEY (`ma_nhan_vien`),
  UNIQUE KEY `ma_tai_khoan` (`ma_tai_khoan`),
  UNIQUE KEY `ma_nhan_vien_noi_bo` (`ma_nhan_vien_noi_bo`),
  KEY `ma_chi_nhanh` (`ma_chi_nhanh`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `nha_cung_cap` (
  `ma_nha_cung_cap` int NOT NULL AUTO_INCREMENT,
  `ten_nha_cung_cap` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ma_so_thue` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `so_dien_thoai` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dia_chi` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'HOAT_DONG',
  PRIMARY KEY (`ma_nha_cung_cap`),
  UNIQUE KEY `ma_so_thue` (`ma_so_thue`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `phieu_chi` (
  `ma_phieu_chi` int NOT NULL AUTO_INCREMENT,
  `ma_nha_cung_cap` int DEFAULT NULL,
  `ma_nhan_vien` int NOT NULL,
  `ma_danh_muc` int NOT NULL,
  `ngay_chi` datetime DEFAULT CURRENT_TIMESTAMP,
  `so_tien` decimal(15,2) NOT NULL,
  `ly_do` text COLLATE utf8mb4_unicode_ci,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'NHAP',
  PRIMARY KEY (`ma_phieu_chi`),
  KEY `ma_nha_cung_cap` (`ma_nha_cung_cap`),
  KEY `ma_nhan_vien` (`ma_nhan_vien`),
  KEY `ma_danh_muc` (`ma_danh_muc`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `phieu_kiem_dinh` (
  `ma_phieu_kiem_dinh` int NOT NULL AUTO_INCREMENT,
  `ma_xe` int NOT NULL,
  `ma_nhan_vien` int NOT NULL,
  `ngay_kiem_dinh` date NOT NULL,
  `so_km_kiem_dinh` int UNSIGNED NOT NULL,
  `ket_luan` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `han_kiem_dinh_tiep_theo` date DEFAULT NULL,
  `ghi_chu` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`ma_phieu_kiem_dinh`),
  KEY `ma_xe` (`ma_xe`),
  KEY `ma_nhan_vien` (`ma_nhan_vien`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `phieu_nhap_kho` (
  `ma_phieu_nhap` int NOT NULL AUTO_INCREMENT,
  `ma_kho` int NOT NULL,
  `ma_nha_cung_cap` int NOT NULL,
  `ma_nhan_vien` int NOT NULL,
  `ngay_nhap` datetime DEFAULT CURRENT_TIMESTAMP,
  `tong_tien` decimal(15,2) DEFAULT '0.00',
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'NHAP',
  `ghi_chu` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`ma_phieu_nhap`),
  KEY `ma_kho` (`ma_kho`),
  KEY `ma_nha_cung_cap` (`ma_nha_cung_cap`),
  KEY `ma_nhan_vien` (`ma_nhan_vien`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `phieu_thu` (
  `ma_phieu_thu` int NOT NULL AUTO_INCREMENT,
  `ma_don_thue` int DEFAULT NULL,
  `ma_nhan_vien` int NOT NULL,
  `ma_danh_muc` int NOT NULL,
  `ngay_thu` datetime DEFAULT CURRENT_TIMESTAMP,
  `so_tien` decimal(15,2) NOT NULL,
  `ly_do` text COLLATE utf8mb4_unicode_ci,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'NHAP',
  PRIMARY KEY (`ma_phieu_thu`),
  KEY `ma_don_thue` (`ma_don_thue`),
  KEY `ma_nhan_vien` (`ma_nhan_vien`),
  KEY `ma_danh_muc` (`ma_danh_muc`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `phieu_xuat_kho` (
  `ma_phieu_xuat` int NOT NULL AUTO_INCREMENT,
  `ma_kho` int NOT NULL,
  `ma_lenh_bao_tri` int DEFAULT NULL,
  `ma_nhan_vien` int NOT NULL,
  `ngay_xuat` datetime DEFAULT CURRENT_TIMESTAMP,
  `ly_do` text COLLATE utf8mb4_unicode_ci,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'NHAP',
  PRIMARY KEY (`ma_phieu_xuat`),
  KEY `ma_kho` (`ma_kho`),
  KEY `ma_lenh_bao_tri` (`ma_lenh_bao_tri`),
  KEY `ma_nhan_vien` (`ma_nhan_vien`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `phi_phat_sinh` (
  `ma_phi_phat_sinh` int NOT NULL AUTO_INCREMENT,
  `ma_don_thue` int NOT NULL,
  `ma_nhan_vien` int DEFAULT NULL,
  `loai_phi` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_tien` decimal(15,2) NOT NULL,
  `ly_do` text COLLATE utf8mb4_unicode_ci,
  `duong_dan_bang_chung` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'CHO_XAC_MINH',
  `ngay_tao` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`ma_phi_phat_sinh`),
  KEY `ma_don_thue` (`ma_don_thue`),
  KEY `ma_nhan_vien` (`ma_nhan_vien`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tai_khoan` (
  `ma_tai_khoan` int NOT NULL AUTO_INCREMENT,
  `ma_vai_tro` int NOT NULL,
  `ten_dang_nhap` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mat_khau_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HOAT_DONG',
  `lan_dang_nhap_cuoi` datetime DEFAULT NULL,
  `ngay_tao` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`ma_tai_khoan`),
  UNIQUE KEY `ten_dang_nhap` (`ten_dang_nhap`),
  UNIQUE KEY `email` (`email`),
  KEY `fk_tk_vai_tro` (`ma_vai_tro`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tai_khoan_ke_toan` (
  `ma_tai_khoan_ke_toan` int NOT NULL AUTO_INCREMENT,
  `so_hieu_tai_khoan` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ten_tai_khoan` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `loai_tai_khoan` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ma_tai_khoan_cap_tren` int DEFAULT NULL,
  `mo_ta` text COLLATE utf8mb4_unicode_ci,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'DANG_SU_DUNG',
  PRIMARY KEY (`ma_tai_khoan_ke_toan`),
  UNIQUE KEY `so_hieu_tai_khoan` (`so_hieu_tai_khoan`),
  KEY `ma_tai_khoan_cap_tren` (`ma_tai_khoan_cap_tren`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `thanh_toan` (
  `ma_thanh_toan` int NOT NULL AUTO_INCREMENT,
  `ma_don_thue` int NOT NULL,
  `loai_giao_dich` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_tien` decimal(15,2) NOT NULL,
  `phuong_thuc` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ma_giao_dich_cong_thanh_toan` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'CHO_XU_LY',
  `thoi_diem_thanh_toan` datetime DEFAULT NULL,
  `ngay_tao` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`ma_thanh_toan`),
  UNIQUE KEY `ma_giao_dich_cong_thanh_toan` (`ma_giao_dich_cong_thanh_toan`),
  KEY `ma_don_thue` (`ma_don_thue`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ton_kho` (
  `ma_ton_kho` int NOT NULL AUTO_INCREMENT,
  `ma_kho` int NOT NULL,
  `ma_vat_tu` int NOT NULL,
  `so_luong_ton` decimal(12,2) DEFAULT '0.00',
  `so_luong_dang_giu` decimal(12,2) DEFAULT '0.00',
  PRIMARY KEY (`ma_ton_kho`),
  UNIQUE KEY `uq_ton_kho` (`ma_kho`,`ma_vat_tu`),
  KEY `ma_vat_tu` (`ma_vat_tu`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `vai_tro` (
  `ma_vai_tro` int NOT NULL AUTO_INCREMENT,
  `ten_vai_tro` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mo_ta` text COLLATE utf8mb4_unicode_ci,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HOAT_DONG',
  PRIMARY KEY (`ma_vai_tro`),
  UNIQUE KEY `ten_vai_tro` (`ten_vai_tro`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `vat_tu` (
  `ma_vat_tu` int NOT NULL AUTO_INCREMENT,
  `ma_vat_tu_noi_bo` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ten_vat_tu` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `don_vi_tinh` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `muc_ton_toi_thieu` decimal(12,2) DEFAULT '0.00',
  `mo_ta` text COLLATE utf8mb4_unicode_ci,
  `trang_thai` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT 'DANG_SU_DUNG',
  PRIMARY KEY (`ma_vat_tu`),
  UNIQUE KEY `ma_vat_tu_noi_bo` (`ma_vat_tu_noi_bo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `xe` (
  `ma_xe` int NOT NULL AUTO_INCREMENT,
  `ma_dong_xe` int NOT NULL,
  `ma_loai_xe` int NOT NULL,
  `ma_chi_nhanh` int NOT NULL,
  `bien_so_xe` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_khung` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `so_may` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nam_san_xuat` smallint DEFAULT NULL,
  `mau_xe` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `so_km_hien_tai` int UNSIGNED DEFAULT '0',
  `gia_thue_ngay` decimal(15,2) NOT NULL,
  `trang_thai` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'SAN_SANG',
  `tien_coc_mac_dinh` decimal(15,2) NOT NULL DEFAULT '5000000.00',
  `phi_tre_moi_gio` decimal(15,2) NOT NULL DEFAULT '100000.00',
  PRIMARY KEY (`ma_xe`),
  UNIQUE KEY `bien_so_xe` (`bien_so_xe`),
  UNIQUE KEY `so_khung` (`so_khung`),
  UNIQUE KEY `so_may` (`so_may`),
  KEY `ma_dong_xe` (`ma_dong_xe`),
  KEY `ma_loai_xe` (`ma_loai_xe`),
  KEY `ma_chi_nhanh` (`ma_chi_nhanh`),
  KEY `idx_xe_trang_thai` (`trang_thai`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `anh_kiem_tra_xe`
  ADD CONSTRAINT `anh_kiem_tra_xe_ibfk_1` FOREIGN KEY (`ma_ban_giao`) REFERENCES `ban_giao_xe` (`ma_ban_giao`) ON DELETE CASCADE,
  ADD CONSTRAINT `anh_kiem_tra_xe_ibfk_2` FOREIGN KEY (`ma_nhan_lai`) REFERENCES `nhan_lai_xe` (`ma_nhan_lai`) ON DELETE CASCADE;

ALTER TABLE `ban_giao_xe`
  ADD CONSTRAINT `ban_giao_xe_ibfk_1` FOREIGN KEY (`ma_don_thue`) REFERENCES `don_thue` (`ma_don_thue`),
  ADD CONSTRAINT `ban_giao_xe_ibfk_2` FOREIGN KEY (`ma_xe`) REFERENCES `xe` (`ma_xe`),
  ADD CONSTRAINT `ban_giao_xe_ibfk_3` FOREIGN KEY (`ma_nhan_vien`) REFERENCES `nhan_vien` (`ma_nhan_vien`);

ALTER TABLE `but_toan_ke_toan`
  ADD CONSTRAINT `but_toan_ke_toan_ibfk_1` FOREIGN KEY (`ma_phieu_thu`) REFERENCES `phieu_thu` (`ma_phieu_thu`) ON DELETE SET NULL,
  ADD CONSTRAINT `but_toan_ke_toan_ibfk_2` FOREIGN KEY (`ma_phieu_chi`) REFERENCES `phieu_chi` (`ma_phieu_chi`) ON DELETE SET NULL;

ALTER TABLE `chi_tiet_but_toan`
  ADD CONSTRAINT `chi_tiet_but_toan_ibfk_1` FOREIGN KEY (`ma_but_toan`) REFERENCES `but_toan_ke_toan` (`ma_but_toan`) ON DELETE CASCADE,
  ADD CONSTRAINT `chi_tiet_but_toan_ibfk_2` FOREIGN KEY (`ma_tai_khoan_ke_toan`) REFERENCES `tai_khoan_ke_toan` (`ma_tai_khoan_ke_toan`);

ALTER TABLE `chi_tiet_don_thue`
  ADD CONSTRAINT `chi_tiet_don_thue_ibfk_1` FOREIGN KEY (`ma_don_thue`) REFERENCES `don_thue` (`ma_don_thue`) ON DELETE CASCADE,
  ADD CONSTRAINT `chi_tiet_don_thue_ibfk_2` FOREIGN KEY (`ma_xe`) REFERENCES `xe` (`ma_xe`);

ALTER TABLE `ct_phieu_nhap`
  ADD CONSTRAINT `ct_phieu_nhap_ibfk_1` FOREIGN KEY (`ma_phieu_nhap`) REFERENCES `phieu_nhap_kho` (`ma_phieu_nhap`) ON DELETE CASCADE,
  ADD CONSTRAINT `ct_phieu_nhap_ibfk_2` FOREIGN KEY (`ma_vat_tu`) REFERENCES `vat_tu` (`ma_vat_tu`);

ALTER TABLE `ct_phieu_xuat`
  ADD CONSTRAINT `ct_phieu_xuat_ibfk_1` FOREIGN KEY (`ma_phieu_xuat`) REFERENCES `phieu_xuat_kho` (`ma_phieu_xuat`) ON DELETE CASCADE,
  ADD CONSTRAINT `ct_phieu_xuat_ibfk_2` FOREIGN KEY (`ma_vat_tu`) REFERENCES `vat_tu` (`ma_vat_tu`);

ALTER TABLE `dong_xe`
  ADD CONSTRAINT `dong_xe_ibfk_1` FOREIGN KEY (`ma_hang_xe`) REFERENCES `hang_xe` (`ma_hang_xe`);

ALTER TABLE `don_thue`
  ADD CONSTRAINT `don_thue_ibfk_1` FOREIGN KEY (`ma_khach_hang`) REFERENCES `khach_hang` (`ma_khach_hang`),
  ADD CONSTRAINT `don_thue_ibfk_2` FOREIGN KEY (`ma_chi_nhanh_nhan`) REFERENCES `chi_nhanh` (`ma_chi_nhanh`),
  ADD CONSTRAINT `don_thue_ibfk_3` FOREIGN KEY (`ma_chi_nhanh_tra`) REFERENCES `chi_nhanh` (`ma_chi_nhanh`);

ALTER TABLE `hinh_anh_xe`
  ADD CONSTRAINT `hinh_anh_xe_ibfk_1` FOREIGN KEY (`ma_xe`) REFERENCES `xe` (`ma_xe`) ON DELETE CASCADE;

ALTER TABLE `hoa_don`
  ADD CONSTRAINT `hoa_don_ibfk_1` FOREIGN KEY (`ma_don_thue`) REFERENCES `don_thue` (`ma_don_thue`);

ALTER TABLE `hop_dong`
  ADD CONSTRAINT `hop_dong_ibfk_1` FOREIGN KEY (`ma_don_thue`) REFERENCES `don_thue` (`ma_don_thue`);

ALTER TABLE `ket_qua_kiem_dinh`
  ADD CONSTRAINT `ket_qua_kiem_dinh_ibfk_1` FOREIGN KEY (`ma_phieu_kiem_dinh`) REFERENCES `phieu_kiem_dinh` (`ma_phieu_kiem_dinh`) ON DELETE CASCADE;

ALTER TABLE `khach_hang`
  ADD CONSTRAINT `fk_khach_hang_nhan_vien_xac_minh_gplx` FOREIGN KEY (`ma_nhan_vien_xac_minh_gplx`) REFERENCES `nhan_vien` (`ma_nhan_vien`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `khach_hang_ibfk_1` FOREIGN KEY (`ma_tai_khoan`) REFERENCES `tai_khoan` (`ma_tai_khoan`);

ALTER TABLE `kho`
  ADD CONSTRAINT `kho_ibfk_1` FOREIGN KEY (`ma_chi_nhanh`) REFERENCES `chi_nhanh` (`ma_chi_nhanh`),
  ADD CONSTRAINT `kho_ibfk_2` FOREIGN KEY (`ma_nhan_vien_quan_ly`) REFERENCES `nhan_vien` (`ma_nhan_vien`) ON DELETE SET NULL;

ALTER TABLE `lenh_bao_tri`
  ADD CONSTRAINT `lenh_bao_tri_ibfk_1` FOREIGN KEY (`ma_xe`) REFERENCES `xe` (`ma_xe`),
  ADD CONSTRAINT `lenh_bao_tri_ibfk_2` FOREIGN KEY (`ma_phieu_kiem_dinh`) REFERENCES `phieu_kiem_dinh` (`ma_phieu_kiem_dinh`) ON DELETE SET NULL,
  ADD CONSTRAINT `lenh_bao_tri_ibfk_3` FOREIGN KEY (`ma_nhan_vien_phu_trach`) REFERENCES `nhan_vien` (`ma_nhan_vien`) ON DELETE SET NULL;

ALTER TABLE `lich_su_don_thue`
  ADD CONSTRAINT `lich_su_don_thue_ibfk_1` FOREIGN KEY (`ma_don_thue`) REFERENCES `don_thue` (`ma_don_thue`) ON DELETE CASCADE,
  ADD CONSTRAINT `lich_su_don_thue_ibfk_2` FOREIGN KEY (`ma_nhan_vien`) REFERENCES `nhan_vien` (`ma_nhan_vien`) ON DELETE SET NULL;

ALTER TABLE `nhan_lai_xe`
  ADD CONSTRAINT `nhan_lai_xe_ibfk_1` FOREIGN KEY (`ma_don_thue`) REFERENCES `don_thue` (`ma_don_thue`),
  ADD CONSTRAINT `nhan_lai_xe_ibfk_2` FOREIGN KEY (`ma_xe`) REFERENCES `xe` (`ma_xe`),
  ADD CONSTRAINT `nhan_lai_xe_ibfk_3` FOREIGN KEY (`ma_nhan_vien`) REFERENCES `nhan_vien` (`ma_nhan_vien`);

ALTER TABLE `nhan_vien`
  ADD CONSTRAINT `nhan_vien_ibfk_1` FOREIGN KEY (`ma_tai_khoan`) REFERENCES `tai_khoan` (`ma_tai_khoan`),
  ADD CONSTRAINT `nhan_vien_ibfk_2` FOREIGN KEY (`ma_chi_nhanh`) REFERENCES `chi_nhanh` (`ma_chi_nhanh`);

ALTER TABLE `phieu_chi`
  ADD CONSTRAINT `phieu_chi_ibfk_1` FOREIGN KEY (`ma_nha_cung_cap`) REFERENCES `nha_cung_cap` (`ma_nha_cung_cap`) ON DELETE SET NULL,
  ADD CONSTRAINT `phieu_chi_ibfk_2` FOREIGN KEY (`ma_nhan_vien`) REFERENCES `nhan_vien` (`ma_nhan_vien`),
  ADD CONSTRAINT `phieu_chi_ibfk_3` FOREIGN KEY (`ma_danh_muc`) REFERENCES `danh_muc_thu_chi` (`ma_danh_muc`);

ALTER TABLE `phieu_kiem_dinh`
  ADD CONSTRAINT `phieu_kiem_dinh_ibfk_1` FOREIGN KEY (`ma_xe`) REFERENCES `xe` (`ma_xe`),
  ADD CONSTRAINT `phieu_kiem_dinh_ibfk_2` FOREIGN KEY (`ma_nhan_vien`) REFERENCES `nhan_vien` (`ma_nhan_vien`);

ALTER TABLE `phieu_nhap_kho`
  ADD CONSTRAINT `phieu_nhap_kho_ibfk_1` FOREIGN KEY (`ma_kho`) REFERENCES `kho` (`ma_kho`),
  ADD CONSTRAINT `phieu_nhap_kho_ibfk_2` FOREIGN KEY (`ma_nha_cung_cap`) REFERENCES `nha_cung_cap` (`ma_nha_cung_cap`),
  ADD CONSTRAINT `phieu_nhap_kho_ibfk_3` FOREIGN KEY (`ma_nhan_vien`) REFERENCES `nhan_vien` (`ma_nhan_vien`);

ALTER TABLE `phieu_thu`
  ADD CONSTRAINT `phieu_thu_ibfk_1` FOREIGN KEY (`ma_don_thue`) REFERENCES `don_thue` (`ma_don_thue`) ON DELETE SET NULL,
  ADD CONSTRAINT `phieu_thu_ibfk_2` FOREIGN KEY (`ma_nhan_vien`) REFERENCES `nhan_vien` (`ma_nhan_vien`),
  ADD CONSTRAINT `phieu_thu_ibfk_3` FOREIGN KEY (`ma_danh_muc`) REFERENCES `danh_muc_thu_chi` (`ma_danh_muc`);

ALTER TABLE `phieu_xuat_kho`
  ADD CONSTRAINT `phieu_xuat_kho_ibfk_1` FOREIGN KEY (`ma_kho`) REFERENCES `kho` (`ma_kho`),
  ADD CONSTRAINT `phieu_xuat_kho_ibfk_2` FOREIGN KEY (`ma_lenh_bao_tri`) REFERENCES `lenh_bao_tri` (`ma_lenh_bao_tri`) ON DELETE SET NULL,
  ADD CONSTRAINT `phieu_xuat_kho_ibfk_3` FOREIGN KEY (`ma_nhan_vien`) REFERENCES `nhan_vien` (`ma_nhan_vien`);

ALTER TABLE `phi_phat_sinh`
  ADD CONSTRAINT `phi_phat_sinh_ibfk_1` FOREIGN KEY (`ma_don_thue`) REFERENCES `don_thue` (`ma_don_thue`),
  ADD CONSTRAINT `phi_phat_sinh_ibfk_2` FOREIGN KEY (`ma_nhan_vien`) REFERENCES `nhan_vien` (`ma_nhan_vien`) ON DELETE SET NULL;

ALTER TABLE `tai_khoan`
  ADD CONSTRAINT `fk_tk_vai_tro` FOREIGN KEY (`ma_vai_tro`) REFERENCES `vai_tro` (`ma_vai_tro`);

ALTER TABLE `tai_khoan_ke_toan`
  ADD CONSTRAINT `tai_khoan_ke_toan_ibfk_1` FOREIGN KEY (`ma_tai_khoan_cap_tren`) REFERENCES `tai_khoan_ke_toan` (`ma_tai_khoan_ke_toan`) ON DELETE SET NULL;

ALTER TABLE `thanh_toan`
  ADD CONSTRAINT `thanh_toan_ibfk_1` FOREIGN KEY (`ma_don_thue`) REFERENCES `don_thue` (`ma_don_thue`);

ALTER TABLE `ton_kho`
  ADD CONSTRAINT `ton_kho_ibfk_1` FOREIGN KEY (`ma_kho`) REFERENCES `kho` (`ma_kho`),
  ADD CONSTRAINT `ton_kho_ibfk_2` FOREIGN KEY (`ma_vat_tu`) REFERENCES `vat_tu` (`ma_vat_tu`);

ALTER TABLE `xe`
  ADD CONSTRAINT `xe_ibfk_1` FOREIGN KEY (`ma_dong_xe`) REFERENCES `dong_xe` (`ma_dong_xe`),
  ADD CONSTRAINT `xe_ibfk_2` FOREIGN KEY (`ma_loai_xe`) REFERENCES `loai_xe` (`ma_loai_xe`),
  ADD CONSTRAINT `xe_ibfk_3` FOREIGN KEY (`ma_chi_nhanh`) REFERENCES `chi_nhanh` (`ma_chi_nhanh`);
