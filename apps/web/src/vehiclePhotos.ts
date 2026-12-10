/** Single source of truth for vehicle imagery across the public, customer, driver and admin rooms. */
export function vehiclePhotoFor(type?: string | null): string {
  const normalizedType = (type ?? "").trim();
  const typeKey = normalizedType || "شاحنة كبيرة";
  const photos: Record<string, string> = {
    "شاحنة كبيرة": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Volvo_FH_Gas_Powered_2023.jpg/960px-Volvo_FH_Gas_Powered_2023.jpg",
    "جرار ومقطورة": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Volvo_FH_Gas_Powered_2023.jpg/960px-Volvo_FH_Gas_Powered_2023.jpg",
    "شاحنة تبريد": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/2023_Hino_S5_Day_Cab_Refrigerator_Box_Truck_in_White%2C_Front_Right%2C_07-13-2023.jpg/960px-2023_Hino_S5_Day_Cab_Refrigerator_Box_Truck_in_White%2C_Front_Right%2C_07-13-2023.jpg",
    "شاحنة مسطحة": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/40/International_MV_Flatbed_Truck_Roseville_2025.jpg/960px-International_MV_Flatbed_Truck_Roseville_2025.jpg",
    "شاحنة مغطاة": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e7/DAF_XB%2C_IAA_2024%2C_Hanover_%28P1190880%29.jpg/960px-DAF_XB%2C_IAA_2024%2C_Hanover_%28P1190880%29.jpg",
    "شاحنة بصندوق مغلق": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8e/Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg/960px-Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg",
    "شاحنة قلاب": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/FAW_Tiger_V_4x2_dump_truck.jpg/960px-FAW_Tiger_V_4x2_dump_truck.jpg",
    "شاحنة صهريج": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4d/Tanker_truck_washing_Martinkyl%C3%A4ntie_in_April_2024.jpg/960px-Tanker_truck_washing_Martinkyl%C3%A4ntie_in_April_2024.jpg",
    "شاحنة متوسطة": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e7/DAF_XB%2C_IAA_2024%2C_Hanover_%28P1190880%29.jpg/960px-DAF_XB%2C_IAA_2024%2C_Hanover_%28P1190880%29.jpg",
    "شاحنة صغيرة": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8e/Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg/960px-Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg",
    "شاحنة صغيرة بصندوق مغلق": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8e/Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg/960px-Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg",
    "شاحنة صغيرة سطحة": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/40/International_MV_Flatbed_Truck_Roseville_2025.jpg/960px-International_MV_Flatbed_Truck_Roseville_2025.jpg",
    "شاحنة صغيرة مغطاة": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8e/Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg/960px-Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg",
    "شاحنة صغيرة مبردة": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/2023_Hino_S5_Day_Cab_Refrigerator_Box_Truck_in_White%2C_Front_Right%2C_07-13-2023.jpg/960px-2023_Hino_S5_Day_Cab_Refrigerator_Box_Truck_in_White%2C_Front_Right%2C_07-13-2023.jpg",
    "بيك أب": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8e/Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg/960px-Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg",
    "شاحنة صغيرة قلاب": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/FAW_Tiger_V_4x2_dump_truck.jpg/960px-FAW_Tiger_V_4x2_dump_truck.jpg",
    "حافلة سياحية": "https://commons.wikimedia.org/wiki/Special:FilePath/Irizar_i6S_coach_bus.jpg?width=960",
    "حافلة بين المدن": "https://commons.wikimedia.org/wiki/Special:FilePath/Irizar_i6S_coach_bus.jpg?width=960",
    "حافلة النقل الحضري": "https://commons.wikimedia.org/wiki/Special:FilePath/Superbus_Golden_Dragon_electric_city_bus.jpg?width=960",
    "حافلة مدرسية": "https://commons.wikimedia.org/wiki/Special:FilePath/Hyundai_County_New_Breeze_2025.jpg?width=960",
    "حافلة نقل العمال": "https://commons.wikimedia.org/wiki/Special:FilePath/Hyundai_HD50s_GT_Class_2_Modern_Mini_Bus_2025.jpg?width=960",
    "حافلة صغيرة (ميني باص)": "https://commons.wikimedia.org/wiki/Special:FilePath/Hyundai_H350_Solati_2025.jpg?width=960"
  };
  return photos[typeKey] || (normalizedType.includes("حافلة") || normalizedType.toLowerCase().includes("bus") ? photos["حافلة سياحية"] : normalizedType.includes("صغير") || normalizedType.includes("متوسط") ? photos["شاحنة صغيرة"] : photos["شاحنة كبيرة"]);
}
