import { Request, Response } from "express";
import Job from "../models/job.model";
import AccountCompany from "../models/account-company.model";
import City from "../models/city.model";
import { findCityById } from "../helpers/city.helper";

// Escape ký tự đặc biệt để input của người dùng không bị hiểu thành regex (tránh ReDoS)
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const search = async (req: Request, res: Response) => {
  try {
    const dataFinal = [];
    let totalPage = 1;
    
    if(Object.keys(req.query).length > 0){
      // Chỉ nhận chuỗi: tham số dạng mảng/object (vd position[$ne]=x) bị bỏ qua để không đi vào điều kiện Mongo.
      const readText = (value: unknown) => typeof value === "string" ? value.trim() : "";

      const find: Record<string, unknown> = {};
      const technology = readText(req.query.technology);
      const cityName = readText(req.query.city);
      const companyName = readText(req.query.company);
      const keyword = readText(req.query.keyword).slice(0, 100);
      const position = readText(req.query.position);
      const workingForm = readText(req.query.workingForm);

      if(technology) {
        find.technologies = technology;
      }

      // Danh sách công ty hợp lệ sau khi lọc theo thành phố và/hoặc tên công ty (null = không lọc).
      let companyIdList: string[] | null = null;

      if(cityName){
        const city = await City.findOne({
          name: cityName
        })

        // Không có thành phố khớp thì không có việc làm nào khớp (trước đây điều kiện bị bỏ qua và trả về tất cả).
        const companyList = city
          ? await AccountCompany.find({ city: `${city.id}` })
          : [];

        companyIdList = companyList.map(item => item.id);
      }

      if(companyName) {
        const company = await AccountCompany.findOne({
          companyName: { $regex: `^${escapeRegex(companyName)}$`, $options: "i" }
        })

        // Kết hợp với bộ lọc thành phố thay vì ghi đè lên nó.
        if(!company) {
          companyIdList = [];
        } else if(companyIdList === null || companyIdList.includes(company.id)) {
          companyIdList = [company.id];
        } else {
          companyIdList = [];
        }
      }

      if(companyIdList !== null) {
        find.companyId = { $in: companyIdList }; // $in: bên trong
      }

      if(keyword) {
        // Từ khóa khớp tiêu đề việc làm hoặc tên công ty.
        const keywordRegex = { $regex: escapeRegex(keyword), $options: "i" };
        const matchedCompanyList = await AccountCompany.find({ companyName: keywordRegex }).select("_id");
        find.$or = [
          { title: keywordRegex },
          { companyId: { $in: matchedCompanyList.map(item => item.id) } }
        ];
      }

      if(position) {
        find.position = position;
      }

      if(workingForm) {
        find.workingForm = workingForm;
      }

      // Phân trang
      const requestedPage = parseInt(readText(req.query.page), 10);
      const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
      const limit = 2;
      const skip = (page - 1) * limit;
      const totalRecord = await Job.countDocuments(find);
      totalPage = Math.ceil(totalRecord/limit);
      // Hết phân trang

      const jobs = await Job
        .find(find)
        .limit(limit)
        .skip(skip)
        .sort({
          createdAt: "desc",
          _id: "desc" // thứ tự ổn định khi nhiều việc làm cùng createdAt
        });

      for(const item of jobs){
        const company = await AccountCompany.findOne({
          _id: item.companyId
        })

        const city = await findCityById(company?.city);
        if(company) {
          const itemFinal = {
            id: item.id,
            companyLogo: company.logo,
            title: item.title,
            companyName: company.companyName,
            salaryMin: item.salaryMin,
            salaryMax: item.salaryMax,
            position: item.position,
            workingForm: item.workingForm,
            cityName: city?.name ?? "",
            technologies: item.technologies
          };
          dataFinal.push(itemFinal);
        }
      }
    }

    res.json({
      code: "success",
      message: "Thành công!",
      jobs: dataFinal,
      totalPage: totalPage
    });
  } catch (error) {
    console.log(error);
    res.json({
      code: "error",
      message: "Không lấy được dữ liệu!"
    });

  }
}