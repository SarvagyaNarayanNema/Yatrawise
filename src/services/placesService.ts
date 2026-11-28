import {
  Destination,
  DestinationPlace,
  FoodCategory,
  FoodSpot,
  PlaceCategory,
  RealityReportItem,
  ShortVideoExperience,
  StayCategory,
  StayOption,
} from '../types/travel';

export const PlacesService = {
  filterByCategory(destination: Destination, category: PlaceCategory | 'All'): DestinationPlace[] {
    if (category === 'All') return destination.places;
    return destination.places.filter((p) => p.category === category);
  },

  getCategories(destination: Destination): PlaceCategory[] {
    return Array.from(new Set(destination.places.map((p) => p.category)));
  },
};

export const FoodService = {
  filterByCategory(destination: Destination, category: FoodCategory | 'All'): FoodSpot[] {
    if (category === 'All') return destination.foodSpots;
    return destination.foodSpots.filter((f) => f.categories.includes(category));
  },

  getAllCategories(): (FoodCategory | 'All')[] {
    return [
      'All',
      'Famous Local Dish',
      'Street Food',
      'Budget Restaurant',
      'Family Restaurant',
      'Cafe',
      'Premium Restaurant',
      'Vegetarian',
      'Vegan',
    ];
  },
};

export const AccommodationService = {
  filterByCategory(destination: Destination, category: StayCategory | 'All'): StayOption[] {
    if (category === 'All') return destination.stays;
    return destination.stays.filter((s) => s.category === category);
  },

  getAllCategories(): (StayCategory | 'All')[] {
    return ['All', 'Hostel', 'Dormitory', 'Homestay', 'Hotel', 'Resort'];
  },
};

export const ReviewService = {
  getCuratedReports(destination: Destination): RealityReportItem[] {
    return destination.realityReports;
  },
};

export const MediaService = {
  getShortExperiences(destination: Destination): ShortVideoExperience[] {
    return destination.videos;
  },
};
