import { propertySearchRepository } from "./propertysearch.repository";
export class PropertySearchService {
  /**
   * @description Search property search
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  search(...args: Parameters<typeof propertySearchRepository.search>) {
    return propertySearchRepository.search(...args);
  }
}

export const propertySearchService = new PropertySearchService();
