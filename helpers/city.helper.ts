import mongoose from "mongoose";
import City from "../models/city.model";

// Công ty chưa chọn thành phố có city = "" (hoặc undefined). Truyền giá trị đó vào _id làm Mongoose ném CastError
// (hoặc bỏ điều kiện lọc), nên chỉ truy vấn khi id hợp lệ.
export const findCityById = async (cityId?: string | null) => {
  if(!cityId || !mongoose.isValidObjectId(cityId)) {
    return null;
  }

  return City.findOne({ _id: cityId });
};
