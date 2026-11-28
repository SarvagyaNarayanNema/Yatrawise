/**
 * Verified real-world Wikimedia Commons photography registry for all 108 Indian destinations
 * and editorial showcases. Zero AI-generated place imagery.
 */

export interface RealPlacePhotoEntry {
  url: string;
  sourceUrl: string;
  title: string;
}

export const REAL_DESTINATION_PHOTOS: Record<string, RealPlacePhotoEntry> = {
  "hr-kurukshetra": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Holy_pic_kkr.jpg/960px-Holy_pic_kkr.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Brahma_Sarovar",
    "title": "Brahma Sarovar"
  },
  "hr-morni-hills": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/93/Mornihills.jpg/960px-Mornihills.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Morni",
    "title": "Morni"
  },
  "hr-sultanpur-np": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Sultanpur_Bird_Sanctuary%2C_Gurgaon.jpg/960px-Sultanpur_Bird_Sanctuary%2C_Gurgaon.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Sultanpur_National_Park",
    "title": "Sultanpur National Park"
  },
  "hp-shimla": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/Landscape_of_Shimla_%2C_Himachal_Pradesh.jpg/960px-Landscape_of_Shimla_%2C_Himachal_Pradesh.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Shimla",
    "title": "Shimla"
  },
  "hp-manali": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/Manali_City.jpg/960px-Manali_City.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Manali,_Himachal_Pradesh",
    "title": "Manali, Himachal Pradesh"
  },
  "hp-dharamshala": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Dharamshala_03_%28Cropped%29.jpg/960px-Dharamshala_03_%28Cropped%29.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Dharamshala",
    "title": "Dharamshala"
  },
  "pb-amritsar": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/The_Golden_Temple_of_Amrithsar_7.jpg/960px-The_Golden_Temple_of_Amrithsar_7.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Golden_Temple",
    "title": "Golden Temple"
  },
  "pb-patiala": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Qila_Mubarak%2C_Patiala_%28Cropped%29.jpg/960px-Qila_Mubarak%2C_Patiala_%28Cropped%29.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Patiala",
    "title": "Patiala"
  },
  "pb-anandpur-sahib": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d0/Khalsa_Heritage_Memorial_176_Edit.jpg/960px-Khalsa_Heritage_Memorial_176_Edit.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Virasat-e-Khalsa",
    "title": "Virasat-e-Khalsa"
  },
  "rj-jaipur": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg/960px-20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Amber_Fort",
    "title": "Amber Fort"
  },
  "rj-udaipur": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Evening_view%2C_City_Palace%2C_Udaipur.jpg/1280px-Evening_view%2C_City_Palace%2C_Udaipur.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Udaipur",
    "title": "Udaipur"
  },
  "rj-jaisalmer": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Jaisalmer_forteresse.jpg/960px-Jaisalmer_forteresse.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Jaisalmer_Fort",
    "title": "Jaisalmer Fort"
  },
  "up-agra": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Taj_Mahal_%28Edited%29.jpeg/960px-Taj_Mahal_%28Edited%29.jpeg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Taj_Mahal",
    "title": "Taj Mahal"
  },
  "up-varanasi": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/DASHASHWAMEDH_GHAT%2C_VARANASI.jpg/960px-DASHASHWAMEDH_GHAT%2C_VARANASI.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:DASHASHWAMEDH_GHAT,_VARANASI.jpg",
    "title": "DASHASHWAMEDH GHAT, VARANASI"
  },
  "up-ayodhya": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Shri_Ram_Janambhoomi_Mandir%2C_Ayodhya_Dham.jpg/960px-Shri_Ram_Janambhoomi_Mandir%2C_Ayodhya_Dham.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Ram_Mandir",
    "title": "Ram Mandir"
  },
  "uk-rishikesh": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/Trayambakeshwar_Temple_VK.jpg/960px-Trayambakeshwar_Temple_VK.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Rishikesh",
    "title": "Rishikesh"
  },
  "uk-nainital": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/28/The_Boat_and_The_Lake.jpg/960px-The_Boat_and_The_Lake.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Nainital_Lake",
    "title": "Nainital Lake"
  },
  "uk-auli": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/Himalayas_near_Auli.jpg/960px-Himalayas_near_Auli.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Himalayas_near_Auli.jpg",
    "title": "Himalayas near Auli"
  },
  "ap-visakhapatnam": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/RK_Beach_Visakhapatnam_Nov_2012_-_02.JPG/960px-RK_Beach_Visakhapatnam_Nov_2012_-_02.JPG",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:RK_Beach_Visakhapatnam_Nov_2012_-_02.JPG",
    "title": "RK Beach Visakhapatnam Nov 2012 - 02"
  },
  "ap-tirupati": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/Tirumala_090615.jpg/960px-Tirumala_090615.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Venkateswara_Temple,_Tirumala",
    "title": "Venkateswara Temple, Tirumala"
  },
  "ap-araku-valley": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/A_view_of_Araku_Valley_hill_station_in_Andhra_Pradesh.jpg/960px-A_view_of_Araku_Valley_hill_station_in_Andhra_Pradesh.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:A_view_of_Araku_Valley_hill_station_in_Andhra_Pradesh.jpg",
    "title": "Araku Valley hill station, Andhra Pradesh"
  },
  "ka-mysuru": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Mysore_Palace_Morning.jpg/960px-Mysore_Palace_Morning.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Mysore_Palace",
    "title": "Mysore Palace"
  },
  "ka-hampi": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg/960px-Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Hampi",
    "title": "Hampi"
  },
  "ka-coorg": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Tadiandamol_Valley%2C_Western_Ghats.jpg/960px-Tadiandamol_Valley%2C_Western_Ghats.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Kodagu_district",
    "title": "Kodagu district"
  },
  "kl-munnar": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b9/Munnar_Overview.jpg/960px-Munnar_Overview.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Munnar",
    "title": "Munnar"
  },
  "kl-alappuzha": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Alappuzha_Boat_Beauty_W.jpg/960px-Alappuzha_Boat_Beauty_W.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Alappuzha",
    "title": "Alappuzha"
  },
  "kl-wayanad": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e8/Blue%2C_Green_%26_White.jpg/960px-Blue%2C_Green_%26_White.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Wayanad_district",
    "title": "Wayanad district"
  },
  "tn-chennai": {
    "url": "https://upload.wikimedia.org/wikipedia/commons/9/99/Kapaleeswarar1.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Kapaleeshwarar_Temple",
    "title": "Kapaleeshwarar Temple"
  },
  "tn-madurai": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/An_aerial_view_of_Madurai_city_from_atop_of_Meenakshi_Amman_temple.jpg/960px-An_aerial_view_of_Madurai_city_from_atop_of_Meenakshi_Amman_temple.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Meenakshi_Temple",
    "title": "Meenakshi Temple"
  },
  "tn-ooty": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/Ooty_lake.jpg/960px-Ooty_lake.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Ooty",
    "title": "Ooty"
  },
  "ts-hyderabad": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/56/Golconda_Fort_005.jpg/960px-Golconda_Fort_005.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Golconda",
    "title": "Golconda"
  },
  "ts-warangal": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Shiv_Linga_at_Warangal_Fort_Complex.jpg/960px-Shiv_Linga_at_Warangal_Fort_Complex.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Warangal_Fort",
    "title": "Warangal Fort"
  },
  "ts-nagarjuna-sagar": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/NagarjunaSagarDam.JPG/960px-NagarjunaSagarDam.JPG",
    "sourceUrl": "https://en.wikipedia.org/wiki/Nagarjuna_Sagar_Dam",
    "title": "Nagarjuna Sagar Dam"
  },
  "br-bodh-gaya": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/Mahabodhi_Temple_Complex%2C_Bodhgaya_%288717524046%29.jpg/960px-Mahabodhi_Temple_Complex%2C_Bodhgaya_%288717524046%29.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Mahabodhi_Temple_Complex,_Bodhgaya_(8717524046).jpg",
    "title": "Mahabodhi Temple Complex, Bodhgaya"
  },
  "br-nalanda": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Temple_No.-_3%2C_Nalanda_Archaeological_Site.jpg/960px-Temple_No.-_3%2C_Nalanda_Archaeological_Site.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Nalanda_mahavihara",
    "title": "Nalanda mahavihara"
  },
  "br-rajgir": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d6/Rajgir_-_046_Side_View_%289242059259%29.jpg/960px-Rajgir_-_046_Side_View_%289242059259%29.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Vishwa_Shanti_Stupa,_Rajgir",
    "title": "Vishwa Shanti Stupa, Rajgir"
  },
  "jh-ranchi": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/be/Hundru_Falls%2C_Jharkhand%2C_India_4.jpg/960px-Hundru_Falls%2C_Jharkhand%2C_India_4.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Hundru_Falls",
    "title": "Hundru Falls"
  },
  "jh-deoghar": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/Baidyanath_temple_and_temple_complex%2C_Deoghar_04.jpg/960px-Baidyanath_temple_and_temple_complex%2C_Deoghar_04.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Baidyanath_Temple",
    "title": "Baidyanath Temple"
  },
  "jh-betla-np": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e7/Entrance_of_Betla_national_park.jpg/960px-Entrance_of_Betla_national_park.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Betla_National_Park",
    "title": "Betla National Park"
  },
  "or-puri": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Shri_Jagannath_temple.jpg/960px-Shri_Jagannath_temple.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Jagannath_Temple,_Puri",
    "title": "Jagannath Temple, Puri"
  },
  "or-konark": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Konarka_Temple.jpg/960px-Konarka_Temple.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Konark_Sun_Temple",
    "title": "Konark Sun Temple"
  },
  "or-chilika-lake": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Birds_eyeview_of_Chilika_Lake.jpg/960px-Birds_eyeview_of_Chilika_Lake.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Chilika_Lake",
    "title": "Chilika Lake"
  },
  "wb-kolkata": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/72/Victoria_Memorial_situated_in_Kolkata.jpg/960px-Victoria_Memorial_situated_in_Kolkata.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Victoria_Memorial,_Kolkata",
    "title": "Victoria Memorial, Kolkata"
  },
  "wb-darjeeling": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/DarjeelingTrainFruitshop_%282%29.jpg/960px-DarjeelingTrainFruitshop_%282%29.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Darjeeling",
    "title": "Darjeeling"
  },
  "wb-sundarbans": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Sundarban_Tiger.jpg/960px-Sundarban_Tiger.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Sundarbans_National_Park",
    "title": "Sundarbans National Park"
  },
  "ga-panaji": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/Road_along_Vasco-da-gama_residence_in_Fontainhas%2C_Panaji.jpg/960px-Road_along_Vasco-da-gama_residence_in_Fontainhas%2C_Panaji.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Fontainhas_(quarter)",
    "title": "Fontainhas (quarter)"
  },
  "ga-palolem-beach": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/Palolem_Beach%2C_South_Goa.jpg/960px-Palolem_Beach%2C_South_Goa.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Palolem_Beach",
    "title": "Palolem Beach"
  },
  "ga-dudhsagar-falls": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Train_near_Dudhsagar_Falls_in_Goa_India%2C_October_1994_%2816688055098%29.jpg/960px-Train_near_Dudhsagar_Falls_in_Goa_India%2C_October_1994_%2816688055098%29.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Train_near_Dudhsagar_Falls_in_Goa_India,_October_1994_(16688055098).jpg",
    "title": "Train near Dudhsagar Falls in Goa India, October 1994 (16688055098)"
  },
  "gj-ahmedabad": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9a/GANDHI_ASHRAM_03.jpg/960px-GANDHI_ASHRAM_03.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Sabarmati_Ashram",
    "title": "Sabarmati Ashram"
  },
  "gj-rann-of-kutch": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/Sunset_-_white_desert.JPG/960px-Sunset_-_white_desert.JPG",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Sunset_-_white_desert.JPG",
    "title": "Sunset - white desert"
  },
  "gj-statue-of-unity": {
    "url": "https://upload.wikimedia.org/wikipedia/commons/1/15/Statue_of_Unity_in_2018.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Statue_of_Unity_in_2018.jpg",
    "title": "Statue of Unity in 2018"
  },
  "mh-mumbai": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Gateway_Of_India.jpg/960px-Gateway_Of_India.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Gateway_Of_India.jpg",
    "title": "Gateway of India, Mumbai"
  },
  "mh-mahabaleshwar": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/MAHABALESWAR_LANDSCAPE.jpg/960px-MAHABALESWAR_LANDSCAPE.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Mahabaleshwar",
    "title": "Mahabaleshwar"
  },
  "mh-ajanta-ellora": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/Ellora_Caves_-_Cave_16_%28Kailash_Temple%29.JPG/960px-Ellora_Caves_-_Cave_16_%28Kailash_Temple%29.JPG",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ellora_Caves_-_Cave_16_(Kailash_Temple).JPG",
    "title": "Ellora Caves - Cave 16 (Kailash Temple)"
  },
  "mp-bhopal": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ca/Upper_Lake%2C_Bhopal%2C_M.P.jpg/960px-Upper_Lake%2C_Bhopal%2C_M.P.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Bhojtal",
    "title": "Bhojtal"
  },
  "mp-pachmarhi": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Pachmarhi_valley_Madhya_Pradesh_INDIA.jpg/960px-Pachmarhi_valley_Madhya_Pradesh_INDIA.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Pachmarhi",
    "title": "Pachmarhi"
  },
  "mp-ujjain": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/Mahakaleshwar_Temple%2C_Ujjain.jpg/960px-Mahakaleshwar_Temple%2C_Ujjain.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Mahakaleshwar_Jyotirlinga",
    "title": "Mahakaleshwar Jyotirlinga"
  },
  "cg-chitrakote-falls": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Chitrakot_waterfalls.JPG/960px-Chitrakot_waterfalls.JPG",
    "sourceUrl": "https://en.wikipedia.org/wiki/Chitrakote_Falls",
    "title": "Chitrakote Falls"
  },
  "cg-mainpat": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/79/MAINPAT%2CAMBIKAPUR_CG.jpg/960px-MAINPAT%2CAMBIKAPUR_CG.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Mainpat",
    "title": "Mainpat"
  },
  "cg-sirpur": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/7th_-_9th_century_Surang_tila_mandapa_before_shrines%2C_Sirpur_monuments_Chhattisgarh.jpg/960px-7th_-_9th_century_Surang_tila_mandapa_before_shrines%2C_Sirpur_monuments_Chhattisgarh.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Sirpur,_Mahasamund",
    "title": "Sirpur, Mahasamund"
  },
  "ar-tawang": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/TawangMonastery.jpg/960px-TawangMonastery.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Tawang_Monastery",
    "title": "Tawang Monastery"
  },
  "ar-ziro-valley": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d0/Ziro_and_its_green_valley.jpg/960px-Ziro_and_its_green_valley.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ziro_and_its_green_valley.jpg",
    "title": "Ziro and its green valley"
  },
  "ar-bomdila": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Bomdila.jpg/960px-Bomdila.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Bomdila",
    "title": "Bomdila"
  },
  "as-guwahati": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/48/Kamakhya_Temple_-_DEV_8829.jpg/960px-Kamakhya_Temple_-_DEV_8829.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Kamakhya_Temple",
    "title": "Kamakhya Temple"
  },
  "as-kaziranga-np": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/Beauty_of_Kaziranga_National_Park.jpg/960px-Beauty_of_Kaziranga_National_Park.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Kaziranga_National_Park",
    "title": "Kaziranga National Park"
  },
  "as-majuli": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Doriya_River_of_Majuli.jpg/960px-Doriya_River_of_Majuli.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Majuli",
    "title": "Majuli"
  },
  "mn-imphal": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2c/Kangla_Sanathong_%28Kangla_Grand_Gate_or_Kangla_Royal_Gate%29_-_Classical_Meitei_architecture_-_in_the_western_side_of_the_Kangla_Fort_%28Kangla_Palace%29_in_Imphal_West_district_of_Manipur_state_%28Kangleipak%29_02.jpg/960px-thumbnail.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Kangla_Sanathong_(Kangla_Grand_Gate_or_Kangla_Royal_Gate)_-_Classical_Meitei_architecture_-_in_the_western_side_of_the_Kangla_Fort_(Kangla_Palace)_in_Imphal_West_district_of_Manipur_state_(Kangleipak)_02.jpg",
    "title": "Kangla Sanathong (Kangla Grand Gate or Kangla Royal Gate) - Classical Meitei architecture - in the western side of the Kangla Fort (Kangla Palace) in Imphal West district of Manipur state (Kangleipak) 02"
  },
  "mn-loktak-lake": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/The_Loktak_Lake.jpg/960px-The_Loktak_Lake.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Loktak_Lake",
    "title": "Loktak Lake"
  },
  "mn-ukhrul": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Partial_View_of_North-Eastern_Ukhrul_Town_01.JPG/960px-Partial_View_of_North-Eastern_Ukhrul_Town_01.JPG",
    "sourceUrl": "https://en.wikipedia.org/wiki/Ukhrul",
    "title": "Ukhrul"
  },
  "ml-shillong": {
    "url": "https://upload.wikimedia.org/wikipedia/commons/6/6a/Umiam_Lake_-_by_Vikramjit_Kakati.png",
    "sourceUrl": "https://en.wikipedia.org/wiki/Umiam_Lake",
    "title": "Umiam Lake"
  },
  "ml-cherrapunji": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/NohKaLikai_Falls_V2_Wiki.jpg/960px-NohKaLikai_Falls_V2_Wiki.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Nohkalikai_Falls",
    "title": "Nohkalikai Falls"
  },
  "ml-dawki": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Umngot_river%2C_Dawki.jpg/960px-Umngot_river%2C_Dawki.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Dawki",
    "title": "Dawki"
  },
  "mz-aizawl": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/DowntownAizawl.png/960px-DowntownAizawl.png",
    "sourceUrl": "https://en.wikipedia.org/wiki/Aizawl",
    "title": "Aizawl"
  },
  "mz-reiek": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bd/Reiek.JPG/960px-Reiek.JPG",
    "sourceUrl": "https://en.wikipedia.org/wiki/Reiek",
    "title": "Reiek"
  },
  "mz-vantawng-falls": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f5/Vantawng_falls_base_Pond_Mizoram_India.jpg/960px-Vantawng_falls_base_Pond_Mizoram_India.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vantawng_falls_base_Pond_Mizoram_India.jpg",
    "title": "Vantawng falls base Pond Mizoram India"
  },
  "nl-kohima": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Cemetery_with_kohima.jpeg/960px-Cemetery_with_kohima.jpeg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Kohima_War_Cemetery",
    "title": "Kohima War Cemetery"
  },
  "nl-dzukou-valley": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Breathtaking_beauty_of_Dzukou_Valley_in_Manipur-Nagaland_border_%28edit%29.jpg/960px-Breathtaking_beauty_of_Dzukou_Valley_in_Manipur-Nagaland_border_%28edit%29.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Dzukou_Valley",
    "title": "Dzukou Valley"
  },
  "nl-khonoma": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/View_of_Khonoma_%282024%29.jpg/960px-View_of_Khonoma_%282024%29.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Khonoma",
    "title": "Khonoma"
  },
  "sk-gangtok": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/Kangch-Goechala.jpg/960px-Kangch-Goechala.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Gangtok",
    "title": "Gangtok"
  },
  "sk-pelling": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/Sunrise_over_Kangchenjunga.jpg/960px-Sunrise_over_Kangchenjunga.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Pelling",
    "title": "Pelling"
  },
  "sk-lachung": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d7/Yumthang_valley%2C_Lachung_Sikkim_India_2012.jpg/960px-Yumthang_valley%2C_Lachung_Sikkim_India_2012.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Yumthang_Valley_of_Flowers",
    "title": "Yumthang Valley of Flowers"
  },
  "tr-agartala": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/Ujjayanta_palace_Tripura_State_Museum_Agartala_India.jpg/960px-Ujjayanta_palace_Tripura_State_Museum_Agartala_India.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Ujjayanta_Palace",
    "title": "Ujjayanta Palace"
  },
  "tr-neermahal": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Neer_Mahal%2C_the_water_palace_of_Tripura_02.jpg/960px-Neer_Mahal%2C_the_water_palace_of_Tripura_02.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Neermahal",
    "title": "Neermahal"
  },
  "tr-unakoti": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f0/Unakoti_3.jpg/960px-Unakoti_3.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Unakoti",
    "title": "Unakoti"
  },
  "an-sri-vijaya-puram": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/Front_View_of_Cellular_Jail%2C_Port_Blair.JPG/960px-Front_View_of_Cellular_Jail%2C_Port_Blair.JPG",
    "sourceUrl": "https://en.wikipedia.org/wiki/Cellular_Jail",
    "title": "Cellular Jail"
  },
  "an-swaraj-dweep": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/63/Havelock%2C_Andaman_%26_Nicobar_Islands.JPG/960px-Havelock%2C_Andaman_%26_Nicobar_Islands.JPG",
    "sourceUrl": "https://en.wikipedia.org/wiki/Havelock_Island",
    "title": "Havelock Island"
  },
  "an-shaheed-dweep": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/Keshet_neal_island_india.jpg/960px-Keshet_neal_island_india.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Neil_Island",
    "title": "Neil Island"
  },
  "ch-rock-garden": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Chandigarh_Rock_Garden_4.jpg/960px-Chandigarh_Rock_Garden_4.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Rock_Garden_of_Chandigarh",
    "title": "Rock Garden of Chandigarh"
  },
  "ch-sukhna-lake": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Sukhna_Lake_Chandigarh_India.jpg/960px-Sukhna_Lake_Chandigarh_India.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Sukhna_Lake",
    "title": "Sukhna Lake"
  },
  "ch-capitol-complex": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1a/Palace_of_Assembly_Chandigarh_2006.jpg/960px-Palace_of_Assembly_Chandigarh_2006.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Chandigarh_Capitol_Complex",
    "title": "Chandigarh Capitol Complex"
  },
  "dn-silvassa": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9a/Dadra_and_Nagar_Haveli_Silvassa_3.jpg/960px-Dadra_and_Nagar_Haveli_Silvassa_3.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Silvassa",
    "title": "Silvassa"
  },
  "dn-daman": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ef/Evening_View_at_Devka_Beach%2C_Daman_-_panoramio.jpg/960px-Evening_View_at_Devka_Beach%2C_Daman_-_panoramio.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Daman,_India",
    "title": "Daman, India"
  },
  "dn-diu": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/Diu_fort_Diu_india.jpg/960px-Diu_fort_Diu_india.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Diu_fort_Diu_india.jpg",
    "title": "Diu fort Diu india"
  },
  "dl-red-fort": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/Delhi_fort.jpg/960px-Delhi_fort.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Red_Fort",
    "title": "Red Fort"
  },
  "dl-qutub-minar": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Bottom_view_of_Qutb_Minar.jpg/960px-Bottom_view_of_Qutb_Minar.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Bottom_view_of_Qutb_Minar.jpg",
    "title": "Bottom view of Qutb Minar"
  },
  "dl-humayuns-tomb": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Tomb_of_Humayun%2C_Delhi.jpg/960px-Tomb_of_Humayun%2C_Delhi.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Humayun%27s_tomb",
    "title": "Humayun's tomb"
  },
  "jk-srinagar": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Dal_Lake_Hazratbal_Srinagar.jpg/960px-Dal_Lake_Hazratbal_Srinagar.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Dal_Lake",
    "title": "Dal Lake"
  },
  "jk-gulmarg": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a9/Ancient_Temple%2C_Gulmarg.jpg/960px-Ancient_Temple%2C_Gulmarg.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Gulmarg",
    "title": "Gulmarg"
  },
  "jk-pahalgam": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/LiddarRiverJhelum.jpeg/960px-LiddarRiverJhelum.jpeg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Pahalgam",
    "title": "Pahalgam"
  },
  "la-leh": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/36/Leh_Palace_2011.jpg/960px-Leh_Palace_2011.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Leh_Palace",
    "title": "Leh Palace"
  },
  "la-nubra-valley": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/5_Nubra_valley.jpg/960px-5_Nubra_valley.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Nubra",
    "title": "Nubra"
  },
  "la-pangong-tso": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/Blue_Pangong_lake_ladakh.jpg/960px-Blue_Pangong_lake_ladakh.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Blue_Pangong_lake_ladakh.jpg",
    "title": "Blue Pangong lake ladakh"
  },
  "ld-kavaratti": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Lakshadweep_kavaratti_india.jpg/960px-Lakshadweep_kavaratti_india.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Lakshadweep_kavaratti_india.jpg",
    "title": "Lakshadweep kavaratti india"
  },
  "ld-agatti": {
    "url": "https://upload.wikimedia.org/wikipedia/commons/5/57/Rowing_to_lagoon.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Rowing_to_lagoon.jpg",
    "title": "Agatti Island Lagoon, Lakshadweep"
  },
  "ld-bangaram": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Sea_off_Bangaram_island%2C_Lakshadweep.jpg/960px-Sea_off_Bangaram_island%2C_Lakshadweep.jpg",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Sea_off_Bangaram_island,_Lakshadweep.jpg",
    "title": "Sea off Bangaram island, Lakshadweep"
  },
  "py-white-town": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Pondicherry-Rock_beach_aerial_view.jpg/960px-Pondicherry-Rock_beach_aerial_view.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Pondicherry",
    "title": "Pondicherry"
  },
  "py-auroville": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/The_Matrimandir_in_Auroville%2C_Tamil_Nadu%2C_India.jpg/960px-The_Matrimandir_in_Auroville%2C_Tamil_Nadu%2C_India.jpg",
    "sourceUrl": "https://en.wikipedia.org/wiki/Matrimandir",
    "title": "Matrimandir"
  },
  "py-karaikal": {
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/83/Karaikal_Beach_JEG2443.JPG/960px-Karaikal_Beach_JEG2443.JPG",
    "sourceUrl": "https://en.wikipedia.org/wiki/Karaikal",
    "title": "Karaikal"
  }
};

export const REAL_EDITORIAL_PHOTOS = {
  heroUdaipur: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Evening_view%2C_City_Palace%2C_Udaipur.jpg/1280px-Evening_view%2C_City_Palace%2C_Udaipur.jpg",
  foodThali: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Rajasthani_Thali_at_Rajdhani.jpg/960px-Rajasthani_Thali_at_Rajdhani.jpg",
  foodSouth: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/Sadya-Aluva-Kerala-IMG_20210320_204532.jpg/960px-Sadya-Aluva-Kerala-IMG_20210320_204532.jpg",
  foodCoastal: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/Goan_Fish_Curry_Rice_%285905803304%29.jpg/960px-Goan_Fish_Curry_Rice_%285905803304%29.jpg",
  foodHimalayan: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/11/Steamed_momos_-_Tibetan_cuisine.jpg/960px-Steamed_momos_-_Tibetan_cuisine.jpg",
  foodEast: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a9/Traditional_Bengali_Thali_8.jpg/960px-Traditional_Bengali_Thali_8.jpg",
  ladakhValley: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/Pangong_Tso_%2870426023%29.jpeg/960px-Pangong_Tso_%2870426023%29.jpeg",
  meghalayaHills: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/51/Living_root_bridges%2C_Nongriat_village%2C_Meghalaya2.jpg/960px-Living_root_bridges%2C_Nongriat_village%2C_Meghalaya2.jpg",
  heritageCourtyard: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Chandra_Mahal%2C_City_Palace%2C_Jaipur%2C_20191218_0951_9043.jpg/960px-Chandra_Mahal%2C_City_Palace%2C_Jaipur%2C_20191218_0951_9043.jpg",
  bhopal: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ca/Upper_Lake%2C_Bhopal%2C_M.P.jpg/960px-Upper_Lake%2C_Bhopal%2C_M.P.jpg",
  pachmarhi: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Pachmarhi_valley_Madhya_Pradesh_INDIA.jpg/960px-Pachmarhi_valley_Madhya_Pradesh_INDIA.jpg",
  jaipur: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg/960px-20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg",
  manali: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/Manali_City.jpg/960px-Manali_City.jpg",
  panaji: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/Road_along_Vasco-da-gama_residence_in_Fontainhas%2C_Panaji.jpg/960px-Road_along_Vasco-da-gama_residence_in_Fontainhas%2C_Panaji.jpg",
  rishikesh: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/Trayambakeshwar_Temple_VK.jpg/960px-Trayambakeshwar_Temple_VK.jpg",
  hampi: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg/960px-Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg",
  gangtok: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/Kangch-Goechala.jpg/960px-Kangch-Goechala.jpg",
  alappuzha: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Alappuzha_Boat_Beauty_W.jpg/960px-Alappuzha_Boat_Beauty_W.jpg",
  darjeeling: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/DarjeelingTrainFruitshop_%282%29.jpg/960px-DarjeelingTrainFruitshop_%282%29.jpg",
} as const;

export function getRegionalFoodPhoto(
  region: string,
  state: string,
  destinationName: string
): { url: string; alt: string } {
  const normalizedState = state.toLowerCase();
  if (
    normalizedState.includes('himachal') ||
    normalizedState.includes('uttarakhand') ||
    normalizedState.includes('jammu') ||
    normalizedState.includes('ladakh') ||
    normalizedState.includes('sikkim') ||
    region === 'Northeast India'
  ) {
    return {
      url: REAL_EDITORIAL_PHOTOS.foodHimalayan,
      alt: `Steamed mountain momos and Himalayan cuisine for ${destinationName}`,
    };
  }
  if (
    normalizedState.includes('goa') ||
    normalizedState.includes('andaman') ||
    normalizedState.includes('lakshadweep') ||
    normalizedState.includes('daman') ||
    normalizedState.includes('maharashtra')
  ) {
    return {
      url: REAL_EDITORIAL_PHOTOS.foodCoastal,
      alt: `Coastal Indian curry and rice platter for ${destinationName}`,
    };
  }
  if (region === 'South India' || normalizedState.includes('puducherry')) {
    return {
      url: REAL_EDITORIAL_PHOTOS.foodSouth,
      alt: `Traditional South Indian banana-leaf meal for ${destinationName}`,
    };
  }
  if (region === 'East India') {
    return {
      url: REAL_EDITORIAL_PHOTOS.foodEast,
      alt: `Traditional Eastern Indian thali meal for ${destinationName}`,
    };
  }
  return {
    url: REAL_EDITORIAL_PHOTOS.foodThali,
    alt: `Traditional North & Central Indian thali platter for ${destinationName}`,
  };
}

export function getRealDestinationPhoto(destinationId: string): RealPlacePhotoEntry | undefined {
  return REAL_DESTINATION_PHOTOS[destinationId];
}

export function getRealDestinationPhotoUrl(destinationId: string): string | undefined {
  return REAL_DESTINATION_PHOTOS[destinationId]?.url;
}

export function isWikimediaImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "upload.wikimedia.org" || parsed.hostname === "thumb.wikimedia.org")
    );
  } catch {
    return false;
  }
}

/**
 * Routes verified Wikimedia image URLs through the server-side cached proxy
 * so browsers never encounter Wikimedia hotlink throttling or HTTP 429 errors.
 */
export function toMediaProxyUrl(rawUrl: string): string {
  if (isWikimediaImageUrl(rawUrl)) {
    return `/api/media/image?url=${encodeURIComponent(rawUrl)}`;
  }
  return rawUrl;
}
